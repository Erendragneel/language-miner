package io.github.erendragneel.languageminer;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Standalone JVM test; no Android device, libraries, or player saves needed. */
public final class PracticeStreakModelTest {
    private static int checks;
    private static void expect(boolean value, String description) {
        checks++;
        if (!value) throw new AssertionError(description);
    }
    private static PracticeStreakModel.Display display(boolean player, String today, String... dates) {
        return PracticeStreakModel.calculate(player, Arrays.asList(dates), LocalDate.parse(today));
    }
    public static void main(String[] arguments) {
        expect(display(false, "2026-11-24").status == PracticeStreakModel.Status.SETUP, "No player shows setup");
        expect(display(true, "2026-11-24").status == PracticeStreakModel.Status.START, "New player can start");
        PracticeStreakModel.Display current = display(true, "2026-11-24", "2026-11-23", "2026-11-24");
        expect(current.days == 2 && current.status == PracticeStreakModel.Status.SECURED, "Today secures streak");
        PracticeStreakModel.Display yesterday = display(true, "2026-11-25", "2026-11-23", "2026-11-24");
        expect(yesterday.days == 2 && yesterday.status == PracticeStreakModel.Status.READY, "Yesterday stays protected");
        PracticeStreakModel.Display missed = display(true, "2026-11-26", "2026-11-23", "2026-11-24");
        expect(missed.days == 0 && missed.status == PracticeStreakModel.Status.COMEBACK, "Full missed day resets");
        expect(display(true, "2026-11-24", "2026-11-22", "2026-11-24").days == 1, "A gap breaks prior run");
        expect(display(true, "2026-11-24", "2026-11-24", "2026-11-23", "2026-11-24").days == 2, "Order and duplicates do not inflate streak");
        expect(display(true, "2026-11-24", "2026-11-25").days == 0, "Future dates never count");
        expect(display(true, "2026-11-24", "2026-11-22", "2026-11-23", "2026-11-24").status == PracticeStreakModel.Status.MILESTONE, "Three-day milestone celebrates");
        expect(display(true, "2026-03-01", "2026-02-28", "2026-03-01").days == 2, "Month boundary");
        expect(display(true, "2028-03-01", "2028-02-28", "2028-02-29", "2028-03-01").days == 3, "Leap day");
        expect(display(true, "2027-01-01", "2026-12-31", "2027-01-01").days == 2, "Year boundary");
        expect(display(true, "2026-03-09", "2026-03-07", "2026-03-08", "2026-03-09").days == 3, "DST uses dates not 24-hour intervals");
        expect(PracticeStreakModel.parseDate("2026-02-30") == null, "Impossible dates rejected");
        expect(PracticeStreakModel.parseDate("2026-2-03") == null, "Noncanonical dates rejected");
        expect(PracticeStreakModel.parseDate("2026-11-24T00:00:00Z") == null, "Timestamps rejected");
        List<String> longRun = new ArrayList<>(); LocalDate end = LocalDate.parse("2026-11-24");
        for (int index = 0; index < PracticeStreakModel.MAX_DATES; index++) longRun.add(end.minusDays(index).toString());
        expect(PracticeStreakModel.calculate(true, longRun, end).days == 4096, "Maximum retained history counts");
        System.out.println("Practice streak calendar model passed: " + checks + " cases.");
    }
}
