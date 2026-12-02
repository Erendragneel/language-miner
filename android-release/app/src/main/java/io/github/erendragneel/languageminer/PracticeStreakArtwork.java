package io.github.erendragneel.languageminer;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;

/** Displays approved Daily Mini Golem artwork while preserving each source pose and aspect ratio. */
final class PracticeStreakArtwork {
    private static final int ART_SIZE = 360;
    private static final int MAX_DECODE_SIZE = 720;
    private PracticeStreakArtwork() {}

    static int resourceFor(PracticeStreakModel.Display state) {
        switch (state.status) {
            case SECURED:
            case MILESTONE: return R.drawable.widget_daily_golem_secured;
            case COMEBACK: return R.drawable.widget_daily_golem_sleepy;
            default: return R.drawable.widget_daily_golem_ready;
        }
    }

    static Bitmap draw(Context context, PracticeStreakModel.Display state) {
        Bitmap result = Bitmap.createBitmap(ART_SIZE, ART_SIZE, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(result);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        Bitmap decoded = null;
        try {
            decoded = decodeSampled(context, resourceFor(state));
            if (decoded == null) decoded = decodeSampled(context,
                state.status == PracticeStreakModel.Status.SECURED || state.status == PracticeStreakModel.Status.MILESTONE
                    ? R.drawable.widget_daily_golem_prismatic : R.drawable.widget_daily_golem_stone);
            if (decoded != null) {
                float available = ART_SIZE - 20f;
                float scale = Math.min(available / decoded.getWidth(), available / decoded.getHeight());
                float width = decoded.getWidth() * scale, height = decoded.getHeight() * scale;
                canvas.drawBitmap(decoded, null,
                    new RectF((ART_SIZE - width) / 2, (ART_SIZE - height) / 2,
                        (ART_SIZE + width) / 2, (ART_SIZE + height) / 2), paint);
            } else drawFallback(context, canvas);
        } catch (RuntimeException ignored) {
            drawFallback(context, canvas);
        } finally {
            if (decoded != null) decoded.recycle();
        }
        // These accents sit outside the unchanged character and never alter its face or pose.
        paint.setColor(Color.parseColor("#D4ECFF"));
        if (state.status == PracticeStreakModel.Status.COMEBACK) {
            paint.setTypeface(android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL));
            paint.setTextSize(38); canvas.drawText("z", 294, 72, paint);
            paint.setTextSize(25); canvas.drawText("z", 325, 45, paint);
        } else if (state.status == PracticeStreakModel.Status.MILESTONE) {
            paint.setColor(Color.parseColor("#FFE49B"));
            for (int index = 0; index < 3; index++) {
                float x = 25 + index * 151, y = 46 + index % 2 * 246;
                canvas.drawCircle(x, y, 6, paint);
                canvas.drawCircle(x + 9, y + 13, 3, paint);
            }
        }
        return result;
    }

    private static Bitmap decodeSampled(Context context, int resource) {
        try {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        options.inScaled = false;
        BitmapFactory.decodeResource(context.getResources(), resource, options);
        if (options.outWidth <= 0 || options.outHeight <= 0) return null;
        options.inSampleSize = 1;
        while ((options.outWidth + options.inSampleSize - 1L) / options.inSampleSize > MAX_DECODE_SIZE
            || (options.outHeight + options.inSampleSize - 1L) / options.inSampleSize > MAX_DECODE_SIZE) options.inSampleSize *= 2;
        options.inJustDecodeBounds = false;
        options.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeResource(context.getResources(), resource, options);
        } catch (android.content.res.Resources.NotFoundException unavailable) { return null; }
    }

    private static void drawFallback(Context context, Canvas canvas) {
        Drawable fallback = context.getDrawable(R.drawable.practice_streak_widget_preview);
        if (fallback != null) { fallback.setBounds(10, 10, ART_SIZE - 10, ART_SIZE - 10); fallback.draw(canvas); }
    }
}
