package io.github.erendragneel.languageminer;

/** Standalone JVM layout-boundary cases, independent of launchers and player saves. */
public final class PracticeStreakLayoutModelTest {
    private static int checks;
    private static void expect(int width, int height, PracticeStreakLayoutModel.Layout expected) {
        checks++;
        if (PracticeStreakLayoutModel.select(width, height) != expected)
            throw new AssertionError("Unexpected arrangement for " + width + "x" + height);
    }
    public static void main(String[] arguments) {
        expect(110, 110, PracticeStreakLayoutModel.Layout.COMPACT);
        expect(100, 100, PracticeStreakLayoutModel.Layout.COMPACT);
        expect(180, 112, PracticeStreakLayoutModel.Layout.WIDE);
        expect(240, 112, PracticeStreakLayoutModel.Layout.WIDE);
        expect(240, 180, PracticeStreakLayoutModel.Layout.LARGE);
        expect(280, 280, PracticeStreakLayoutModel.Layout.LARGE);
        expect(229, 180, PracticeStreakLayoutModel.Layout.COMPACT);
        expect(230, 170, PracticeStreakLayoutModel.Layout.LARGE);
        expect(230, 169, PracticeStreakLayoutModel.Layout.COMPACT);
        expect(300, 160, PracticeStreakLayoutModel.Layout.WIDE);
        expect(180, 140, PracticeStreakLayoutModel.Layout.COMPACT);
        expect(179, 100, PracticeStreakLayoutModel.Layout.COMPACT);
        System.out.println("Practice streak layout model passed: " + checks + " cases.");
    }
}
