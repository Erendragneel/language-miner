package io.github.erendragneel.languageminer;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.AbsoluteSizeSpan;
import android.util.TypedValue;
import android.widget.RemoteViews;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.TreeSet;
import org.json.JSONArray;
import org.json.JSONObject;

/** An on-device reminder; it stores only an opaque player ID and practice dates. */
public class PracticeStreakWidget extends AppWidgetProvider {
    private static final String PREFS = "practice_streak_widget_v1";
    private static final String REFRESH = "io.github.erendragneel.languageminer.REFRESH_PRACTICE_STREAK";
    private static final int MAX_SNAPSHOT_BYTES = 65536;
    private static final Class<?>[] PROVIDERS = {
        PracticeStreakWidget.class, PracticeStreakCompactWidget.class, PracticeStreakLargeWidget.class
    };

    static void updateSnapshot(Context context, String json) {
        if (json == null || json.length() > MAX_SNAPSHOT_BYTES
            || json.getBytes(StandardCharsets.UTF_8).length > MAX_SNAPSHOT_BYTES) return;
        try {
            JSONObject snapshot = new JSONObject(json);
            if (snapshot.optInt("version", 0) != 1) return;
            String player = snapshot.getString("profileId");
            if (!player.matches("[A-Za-z0-9_.:-]{1,256}")) return;
            JSONArray rawDates = snapshot.getJSONArray("practiceDates");
            if (rawDates.length() > PracticeStreakModel.MAX_DATES) return;
            TreeSet<String> dates = new TreeSet<>();
            for (int index = 0; index < rawDates.length(); index++) {
                Object raw = rawDates.get(index);
                if (!(raw instanceof String) || PracticeStreakModel.parseDate((String) raw) == null) return;
                dates.add((String) raw);
            }
            preferences(context).edit().putString("player", player)
                .putString("dates", new JSONArray(dates).toString()).apply();
            refreshAll(context);
        } catch (Exception ignored) {
            // Reject malformed input atomically; a bad message cannot erase a valid snapshot.
        }
    }

    static void clearSnapshot(Context context) {
        preferences(context).edit().clear().apply();
        refreshAll(context);
    }

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static PracticeStreakModel.Display display(Context context) {
        SharedPreferences prefs = preferences(context);
        ArrayList<String> dates = new ArrayList<>();
        try {
            JSONArray saved = new JSONArray(prefs.getString("dates", "[]"));
            for (int index = 0; index < Math.min(saved.length(), PracticeStreakModel.MAX_DATES); index++)
                dates.add(saved.optString(index));
        } catch (Exception ignored) { /* A corrupt reminder never modifies the game's save. */ }
        return PracticeStreakModel.calculate(!prefs.getString("player", "").isEmpty(), dates, LocalDate.now());
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int count = 0;
        for (Class<?> provider : PROVIDERS) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider));
            count += ids.length;
            for (int id : ids) render(context, manager, id);
        }
        scheduleRollover(context, count > 0);
    }

    private static void render(Context context, AppWidgetManager manager, int id) {
        PracticeStreakModel.Display state = display(context);
        String count = state.days > 0
            ? context.getResources().getQuantityString(R.plurals.streak_widget_days, state.days, state.days)
            : context.getString(R.string.streak_widget_start);
        int messageId, compactMessageId;
        switch (state.status) {
            case SETUP: messageId = R.string.streak_widget_setup_message; compactMessageId = R.string.streak_widget_compact_setup; break;
            case READY: messageId = R.string.streak_widget_ready_message; compactMessageId = R.string.streak_widget_compact_ready; break;
            case SECURED: messageId = R.string.streak_widget_secured_message; compactMessageId = R.string.streak_widget_compact_secured; break;
            case MILESTONE: messageId = R.string.streak_widget_milestone_message; compactMessageId = R.string.streak_widget_compact_milestone; break;
            case COMEBACK: messageId = R.string.streak_widget_comeback_message; compactMessageId = R.string.streak_widget_compact_comeback; break;
            default: messageId = R.string.streak_widget_start_message; compactMessageId = R.string.streak_widget_compact_start;
        }
        String message = context.getString(messageId);
        AppWidgetProviderInfo info = manager.getAppWidgetInfo(id);
        String provider = info == null ? "" : info.provider.getClassName();
        int defaultWidth = provider.equals(PracticeStreakCompactWidget.class.getName()) ? 110 : 240;
        int defaultHeight = provider.equals(PracticeStreakLargeWidget.class.getName()) ? 180
            : provider.equals(PracticeStreakCompactWidget.class.getName()) ? 110 : 112;
        Bundle bounds = manager.getAppWidgetOptions(id);
        boolean landscape = context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        int width = bounds.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
            : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, defaultWidth);
        int height = bounds.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
            : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, defaultHeight);
        PracticeStreakLayoutModel.Layout arrangement = PracticeStreakLayoutModel.select(width, height);
        int layout = arrangement == PracticeStreakLayoutModel.Layout.LARGE ? R.layout.practice_streak_widget_large
            : arrangement == PracticeStreakLayoutModel.Layout.COMPACT ? R.layout.practice_streak_widget_compact
            : R.layout.practice_streak_widget;
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        int background = state.status == PracticeStreakModel.Status.COMEBACK ? R.drawable.practice_streak_widget_indigo
            : state.status == PracticeStreakModel.Status.SECURED || state.status == PracticeStreakModel.Status.MILESTONE
                ? R.drawable.practice_streak_widget_emerald : R.drawable.practice_streak_widget_background;
        views.setImageViewResource(R.id.streak_widget_tint, background);
        SpannableString visibleCount = new SpannableString((state.days > 0 ? "🔥 " : "") + count);
        if (state.days > 0) visibleCount.setSpan(new AbsoluteSizeSpan(14, true), 0, 2, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        views.setTextViewText(R.id.streak_widget_count, visibleCount);
        views.setTextViewText(R.id.streak_widget_message, arrangement == PracticeStreakLayoutModel.Layout.COMPACT
            ? context.getString(compactMessageId) : message);
        int countSize = arrangement == PracticeStreakLayoutModel.Layout.COMPACT ? (state.days >= 100 ? 14 : state.days >= 10 ? 16 : 18)
            : state.days >= 1000 ? 18 : state.days >= 100 ? 20 : arrangement == PracticeStreakLayoutModel.Layout.LARGE ? 26 : width < 220 ? 21 : 25;
        views.setTextViewTextSize(R.id.streak_widget_count, TypedValue.COMPLEX_UNIT_SP,
            countSize);
        views.setImageViewBitmap(R.id.streak_widget_mascot, PracticeStreakArtwork.draw(context, state));
        views.setContentDescription(R.id.streak_widget_root,
            context.getString(R.string.streak_widget_accessibility, count, message));
        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(R.id.streak_widget_root,
            PendingIntent.getActivity(context, 9201, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        manager.updateAppWidget(id, views);
    }

    private static void scheduleRollover(Context context, boolean enabled) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Intent refresh = new Intent(context, PracticeStreakWidget.class).setAction(REFRESH);
        PendingIntent pending = PendingIntent.getBroadcast(context, 9202, refresh,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(pending);
        if (!enabled) return;
        long nextDay = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        // Inexact and non-waking: no exact-alarm permission, notification, or background service.
        // The provider's 30-minute updates also repair delayed alarms after a device resumes.
        alarms.set(AlarmManager.RTC, nextDay, pending);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) { refreshAll(context); }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id);
    }
    @Override public void onDisabled(Context context) { refreshAll(context); }
    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (REFRESH.equals(action) || Intent.ACTION_DATE_CHANGED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            || Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action))
            refreshAll(context);
    }
}
