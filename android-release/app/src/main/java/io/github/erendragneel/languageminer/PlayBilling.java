package io.github.erendragneel.languageminer;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import com.android.billingclient.api.*;
import org.json.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

/** Google owns purchases; JSON saves never establish an entitlement. */
final class PlayBilling implements PurchasesUpdatedListener {
    private static final String[] IDS={"lm_supporter","lm_companion_keeper","lm_settlement_founder"};
    private final Activity activity;
    private final BillingClient client;
    private final java.util.function.Consumer<String> publish;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Map<String,ProductDetails> products=new HashMap<>();
    private final Map<String,String> offers=new HashMap<>();
    private List<Purchase> owned=Collections.emptyList();
    private boolean connecting=false,closed=false,busy=false,purchasesLoaded=false;
    private int tier=0;
    private long expires=0;
    private int generation=0;
    private String message="Connecting to Google Play…";
    PlayBilling(Activity activity,java.util.function.Consumer<String> publish){
        this.activity=activity;this.publish=publish;
        // A preparation build must not start Google Billing or its diagnostic
        // transport just because a player opens the offline learning game.
        client=configured()?BillingClient.newBuilder(activity).setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build():null;
        if(!configured())message="Membership purchases are disabled in this preparation build. Free learning works offline.";
    }
    private boolean configured(){return !BuildConfig.PLAY_VERIFICATION_URL.isEmpty();}
    void refresh(){
        if(closed)return;
        if(!configured()){
            tier=0;expires=0;owned=Collections.emptyList();purchasesLoaded=false;busy=false;
            message="Membership purchases are disabled in this preparation build. Free learning works offline.";
            emit();return;
        }
        if(expires<=System.currentTimeMillis())tier=0;
        if(!client.isReady()){
            if(connecting){emit();return;}connecting=true;
            client.startConnection(new BillingClientStateListener(){
                public void onBillingSetupFinished(BillingResult r){connecting=false;if(closed)return;if(r.getResponseCode()==BillingClient.BillingResponseCode.OK){loadProducts();query();}else{message="Google Play is unavailable. Try Restore purchases again.";emit();}}
                public void onBillingServiceDisconnected(){message="Google Play disconnected. Retry when connected.";emit();}
            });
        }else{loadProducts();query();}
    }
    private void loadProducts(){
        List<QueryProductDetailsParams.Product> list=new ArrayList<>();
        for(String id:IDS)list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.SUBS).build());
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(),(r,result)->activity.runOnUiThread(()->{
            if(closed)return;products.clear();offers.clear();
            if(r.getResponseCode()==BillingClient.BillingResponseCode.OK)for(ProductDetails p:result.getProductDetailsList()){
                if(p.getSubscriptionOfferDetails()==null)continue;
                for(ProductDetails.SubscriptionOfferDetails o:p.getSubscriptionOfferDetails())if("monthly".equals(o.getBasePlanId())&&o.getOfferId()==null){
                    List<ProductDetails.PricingPhase> phases=o.getPricingPhases().getPricingPhaseList();
                    if(phases.isEmpty()||!"P1M".equals(phases.get(phases.size()-1).getBillingPeriod()))continue;
                    products.put(p.getProductId(),p);offers.put(p.getProductId(),o.getOfferToken());break;
                }
            }
            emit();
        }));
    }
    private void query(){
        busy=true;emit();
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),(r,p)->activity.runOnUiThread(()->{
            if(closed)return;
            if(r.getResponseCode()!=BillingClient.BillingResponseCode.OK){busy=false;purchasesLoaded=false;message="Could not restore purchases. Check your Google Play connection.";emit();return;}
            process(p);
        }));
    }
    @Override public void onPurchasesUpdated(BillingResult r,List<Purchase> p){activity.runOnUiThread(()->{
        if(closed)return;
        if(!configured()){refresh();return;}
        if(r.getResponseCode()==BillingClient.BillingResponseCode.OK){query();}
        else if(r.getResponseCode()==BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED){query();}
        else{message=r.getResponseCode()==BillingClient.BillingResponseCode.USER_CANCELED?"Purchase cancelled. No new benefits were granted.":"Purchase could not finish. Use Restore purchases to check its status.";emit();}
    });}
    private void process(List<Purchase> purchases){
        purchasesLoaded=true;
        owned=new ArrayList<>();JSONArray tokens=new JSONArray();boolean pending=false;
        for(Purchase p:purchases){boolean known=false;for(String id:p.getProducts())if(Arrays.asList(IDS).contains(id))known=true;if(!known)continue;owned.add(p);
            if(p.getPurchaseState()==Purchase.PurchaseState.PURCHASED)tokens.put(p.getPurchaseToken());else if(p.getPurchaseState()==Purchase.PurchaseState.PENDING)pending=true;
        }
        int current=++generation;
        if(tokens.length()==0){tier=0;expires=0;busy=false;message=pending?"Payment pending. Benefits unlock after Google confirms payment.":"No active Google Play subscription. Learning remains free.";emit();return;}
        if(!configured()){busy=false;tier=0;expires=0;message="Subscriptions are not available in this build yet. Developer billing setup is required.";emit();return;}
        busy=true;message="Verifying your subscription…";emit();
        worker.execute(()->{
            try{
                JSONObject request=new JSONObject().put("purchaseTokens",tokens);
                HttpURLConnection connection=(HttpURLConnection)new URL(BuildConfig.PLAY_VERIFICATION_URL).openConnection();
                connection.setConnectTimeout(15000);connection.setReadTimeout(15000);connection.setInstanceFollowRedirects(false);
                connection.setRequestMethod("POST");connection.setRequestProperty("Content-Type","application/json");connection.setDoOutput(true);
                JSONObject response;
                try{
                    try(OutputStream out=connection.getOutputStream()){out.write(request.toString().getBytes(StandardCharsets.UTF_8));}
                    if(connection.getResponseCode()!=200)throw new IOException("Verification failed");
                    try(InputStream in=connection.getInputStream()){
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[1024];int count;
                        while((count=in.read(buffer))!=-1){if(bytes.size()+count>16384)throw new IOException("Response too large");bytes.write(buffer,0,count);}
                        response=new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8));
                    }
                }finally{connection.disconnect();}
                int verified=response.getInt("tier");long expiry=response.getLong("expiresAt");
                if(verified<0||verified>3||(verified>0&&expiry<=System.currentTimeMillis()))throw new IOException("Invalid entitlement");
                activity.runOnUiThread(()->{if(closed||current!=generation)return;busy=false;tier=verified;expires=expiry;message=tier>0?"Your Google Play subscription is active.":"Your subscription has ended or is not currently entitled.";emit();});
            }catch(Exception error){activity.runOnUiThread(()->{if(closed||current!=generation)return;busy=false;tier=0;expires=0;message="Verification unavailable. Your purchase is retained by Google Play; reconnect and restore purchases.";emit();});}
        });
    }
    void buy(String id){
        if(closed)return;
        if(!configured()){message="Membership purchases are disabled in this preparation build. Free learning works offline.";emit();return;}
        if(!client.isReady()||!purchasesLoaded||busy||!products.containsKey(id)){message="Purchases are unavailable. Restore purchases or try again later.";emit();return;}
        // Prevent overlapping recurring memberships. Manage the current plan before switching.
        if(!owned.isEmpty()){message="You already have a subscription or pending payment. Manage it in Google Play; another tier is available after the current membership ends.";emit();return;}
        BillingFlowParams.ProductDetailsParams item=BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(products.get(id)).setOfferToken(offers.get(id)).build();
        BillingResult r=client.launchBillingFlow(activity,BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(item)).build());
        if(r.getResponseCode()!=BillingClient.BillingResponseCode.OK){message="Google Play could not open checkout. Please retry.";emit();}
    }
    void manage(){
        if(closed)return;
        if(!configured()){message="Membership purchases are disabled in this preparation build. Free learning works offline.";emit();return;}
        try{activity.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/account/subscriptions?package=io.github.erendragneel.languageminer")));}catch(android.content.ActivityNotFoundException error){message="Open Google Play → Payments & subscriptions → Subscriptions.";emit();}
    }
    void emit(){
        if(closed)return;
        try{
            if(expires<=System.currentTimeMillis())tier=0;
            JSONArray catalog=new JSONArray();
            for(int i=0;i<IDS.length;i++){
                String id=IDS[i];JSONObject item=new JSONObject().put("id",id).put("tier",i+1).put("available",configured()&&purchasesLoaded&&products.containsKey(id)&&owned.isEmpty()&&!busy);
                ProductDetails p=products.get(id);
                if(p!=null)for(ProductDetails.SubscriptionOfferDetails o:p.getSubscriptionOfferDetails())if(o.getOfferToken().equals(offers.get(id))){List<ProductDetails.PricingPhase> phases=o.getPricingPhases().getPricingPhaseList();if(!phases.isEmpty())item.put("price",phases.get(phases.size()-1).getFormattedPrice());}
                catalog.put(item);
            }
            publish.accept(new JSONObject().put("tier",tier).put("expiresAt",expires).put("configured",configured()).put("busy",busy).put("message",message).put("products",catalog).toString());
        }catch(JSONException error){throw new IllegalStateException(error);}
    }
    void close(){closed=true;generation++;worker.shutdownNow();if(client!=null)client.endConnection();}
}
