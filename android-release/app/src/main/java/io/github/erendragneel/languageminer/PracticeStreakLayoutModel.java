package io.github.erendragneel.languageminer;

/** Selects the readable arrangement from the launcher's actual available dp bounds. */
final class PracticeStreakLayoutModel {
    enum Layout { COMPACT, WIDE, LARGE }
    private PracticeStreakLayoutModel() {}
    static Layout select(int widthDp, int heightDp) {
        if (widthDp >= 230 && heightDp >= 170) return Layout.LARGE;
        if (widthDp >= 180 && widthDp >= heightDp * 1.4) return Layout.WIDE;
        return Layout.COMPACT;
    }
}
