package io.github.erendragneel.languageminer;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Collection;
import java.util.NavigableSet;
import java.util.TreeSet;

/** Calendar-only streak rules shared by the widget and its JVM regression test. */
final class PracticeStreakModel {
    static final int MAX_DATES = 4096;
    enum Status { SETUP, START, READY, SECURED, MILESTONE, COMEBACK }
    static final class Display {
        final int days;
        final Status status;
        final int expression;
        Display(int days, Status status, int expression) {
            this.days = days; this.status = status; this.expression = expression;
        }
    }

    private PracticeStreakModel() {}

    static LocalDate parseDate(String value) {
        if (value == null || !value.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) return null;
        try { return LocalDate.parse(value); } catch (DateTimeParseException error) { return null; }
    }

    static Display calculate(boolean hasPlayer, Collection<String> dates, LocalDate today) {
        if (!hasPlayer) return new Display(0, Status.SETUP, 0);
        NavigableSet<LocalDate> days = new TreeSet<>();
        for (String raw : dates) {
            LocalDate date = parseDate(raw);
            if (date != null && !date.isAfter(today)) days.add(date);
        }
        // Use the long,long overload available before minSdk 26. The long,int
        // overload requires Android API 31 even though a desktop JDK accepts it.
        int expression = (int) Math.floorMod(today.toEpochDay(), 5L);
        if (days.isEmpty()) return new Display(0, Status.START, expression);
        LocalDate latest = days.last();
        if (latest.isBefore(today.minusDays(1))) return new Display(0, Status.COMEBACK, expression);
        int streak = 0;
        for (LocalDate cursor = latest; days.contains(cursor); cursor = cursor.minusDays(1)) streak++;
        if (!latest.equals(today)) return new Display(streak, Status.READY, expression);
        boolean milestone = streak == 3 || streak == 7 || streak == 10 || streak == 30
            || streak == 50 || streak == 100 || streak >= 14 && streak % 7 == 0;
        return new Display(streak, milestone ? Status.MILESTONE : Status.SECURED, expression);
    }
}
