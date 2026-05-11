package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import com.typingshark.catalog.dto.VariantWeights;
import com.typingshark.catalog.dto.Words;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.stream.Stream;

/**
 * In-memory catalog of all 30 levels, generated programmatically from the
 * difficulty formula in the Levels &amp; Progression spec.
 *
 * <p>Strict cross-level uniqueness: each master-list word appears in at most
 * one level, guaranteed by a cursor-advance partition over a seeded shuffle of
 * each bucket. The same shuffle seed produces identical level assignments across
 * every server boot.
 *
 * <p>Difficulty tiers:
 * <ul>
 *   <li>Easy   (levels 1–10)  – Surface Shallows – 18 short / 14 medium / 8 long per level</li>
 *   <li>Medium (levels 11–20) – Reef Run         – 12 short / 18 medium / 14 long per level</li>
 *   <li>Hard   (levels 21–30) – Twilight Trench  – 8 short / 16 medium / 22 long per level</li>
 * </ul>
 */
@Repository
public class LevelRepository {

    // Arbitrary fixed seed for deterministic shuffles across boots.
    private static final long SHUFFLE_SEED = 8675309L;

    // Variant weights per tier (unchanged from change 0014)
    private static final VariantWeights EASY_WEIGHTS =
            new VariantWeights(0.45, 0.10, 0.20, 0.05, 0.20);
    private static final VariantWeights MEDIUM_WEIGHTS =
            new VariantWeights(0.20, 0.30, 0.25, 0.10, 0.15);
    private static final VariantWeights HARD_WEIGHTS =
            new VariantWeights(0.10, 0.45, 0.20, 0.15, 0.10);

    private final Map<String, Level> levels;

    public LevelRepository() {
        // Shuffle each bucket once with its own seed for independence.
        List<String> shortShuffled  = shuffleCopy(MasterWordList.SHORT,  SHUFFLE_SEED);
        List<String> mediumShuffled = shuffleCopy(MasterWordList.MEDIUM, SHUFFLE_SEED + 1);
        List<String> longShuffled   = shuffleCopy(MasterWordList.LONG,   SHUFFLE_SEED + 2);
        List<String> xLongShuffled  = shuffleCopy(MasterWordList.XLONG,  SHUFFLE_SEED + 3);

        int shortCursor = 0;
        int mediumCursor = 0;
        int longCursor = 0;
        int xLongCursor = 0;
        Map<String, Level> map = new HashMap<>();

        for (int n = 1; n <= 30; n++) {
            int shortN = sliceShort(n);
            int mediumN = sliceMedium(n);
            int longN = sliceLong(n);
            int xLongN = sliceXLong(n);

            if (shortCursor + shortN > shortShuffled.size()) {
                throw new IllegalStateException(
                    "SHORT bucket exhausted at level " + n + ": need " + shortN
                    + " but only " + (shortShuffled.size() - shortCursor) + " remain");
            }
            if (mediumCursor + mediumN > mediumShuffled.size()) {
                throw new IllegalStateException(
                    "MEDIUM bucket exhausted at level " + n + ": need " + mediumN
                    + " but only " + (mediumShuffled.size() - mediumCursor) + " remain");
            }
            if (longCursor + longN > longShuffled.size()) {
                throw new IllegalStateException(
                    "LONG bucket exhausted at level " + n + ": need " + longN
                    + " but only " + (longShuffled.size() - longCursor) + " remain");
            }
            if (xLongCursor + xLongN > xLongShuffled.size()) {
                throw new IllegalStateException(
                    "XLONG bucket exhausted at level " + n + ": need " + xLongN
                    + " but only " + (xLongShuffled.size() - xLongCursor) + " remain");
            }

            final List<String> shortSlice =
                    List.copyOf(shortShuffled.subList(shortCursor, shortCursor + shortN));
            final List<String> mediumSlice =
                    List.copyOf(mediumShuffled.subList(mediumCursor, mediumCursor + mediumN));
            final List<String> longSlice =
                    List.copyOf(longShuffled.subList(longCursor, longCursor + longN));
            final List<String> xLongSlice =
                    List.copyOf(xLongShuffled.subList(xLongCursor, xLongCursor + xLongN));

            shortCursor += shortN;
            mediumCursor += mediumN;
            longCursor += longN;
            xLongCursor += xLongN;

            Level level = buildLevel(n, shortSlice, mediumSlice, longSlice, xLongSlice);
            map.put(level.id(), level);
        }

        levels = Map.copyOf(map);
    }

    public Optional<Level> findById(String id) {
        return Optional.ofNullable(levels.get(id));
    }

    public List<Level> findAll() {
        return levels.values().stream()
                .sorted((a, b) -> {
                    int numA = Integer.parseInt(a.id().replace("level-", ""));
                    int numB = Integer.parseInt(b.id().replace("level-", ""));
                    return Integer.compare(numA, numB);
                })
                .toList();
    }

    // ------------------------------------------------------------------
    // Per-tier slice sizes
    // ------------------------------------------------------------------

    /** Short-word pool size for level n. */
    private static int sliceShort(int n) {
        return n <= 10 ? 18 : n <= 20 ? 12 : 8;
    }

    /** Medium-word pool size for level n. */
    private static int sliceMedium(int n) {
        return n <= 10 ? 14 : n <= 20 ? 18 : 16;
    }

    /** Long-word pool size for level n. */
    private static int sliceLong(int n) {
        return n <= 10 ? 8 : n <= 20 ? 14 : 22;
    }

    /** XLong-word pool size for level n (10–12 char words). */
    private static int sliceXLong(int n) {
        return n <= 10 ? 4 : n <= 20 ? 8 : 14;
    }

    // ------------------------------------------------------------------
    // Level builder
    // ------------------------------------------------------------------

    private static Level buildLevel(int n, List<String> shortSlice,
                                    List<String> mediumSlice, List<String> longSlice,
                                    List<String> xLongSlice) {
        String id = "level-" + n;

        if (n <= 10) {
            // Easy: starts very slow, gentle ramp — give players time to type
            int ti = n - 1;
            String name = "Surface Shallows " + n;
            double spawnRate = 0.4 + ti * 0.03;  // 0.40 → 0.67 fish/s
            int baseSpeed = 40 + ti * 4;           // 40 → 76 px/s (was 60→105)
            int fishQuota = 12 + ti * 2;
            int durationSeconds = 60;
            int maxActive = 3 + ti / 4;
            return buildRecord(id, name, "easy", durationSeconds, spawnRate,
                    fishQuota, baseSpeed, maxActive, shortSlice, mediumSlice, longSlice,
                    xLongSlice, EASY_WEIGHTS);

        } else if (n <= 20) {
            // Medium: moderate speed, noticeable ramp
            int ti = n - 11;
            String name = "Reef Run " + (ti + 1);
            double spawnRate = 0.7 + ti * 0.04;   // 0.70 → 1.06 fish/s (was 1.0→1.36)
            int baseSpeed = 80 + ti * 5;            // 80 → 125 px/s (was 90→135)
            int fishQuota = 22 + ti * 2;
            int durationSeconds = 75;
            int maxActive = 5 + ti / 5;
            return buildRecord(id, name, "medium", durationSeconds, spawnRate,
                    fishQuota, baseSpeed, maxActive, shortSlice, mediumSlice, longSlice,
                    xLongSlice, MEDIUM_WEIGHTS);

        } else {
            // Hard: fast but not impossible — tops out at 120px/s (was 175px/s)
            int ti = n - 21;
            String name = "Twilight Trench " + (ti + 1);
            double spawnRate = 1.1 + ti * 0.04;   // 1.10 → 1.46 fish/s (was 1.4→1.76)
            int baseSpeed = 90 + ti * 3;            // 90 → 117 px/s (was 130→175)
            int fishQuota = 35 + ti * 2;
            int durationSeconds = 90;
            int maxActive = 7 + ti / 5;
            return buildRecord(id, name, "hard", durationSeconds, spawnRate,
                    fishQuota, baseSpeed, maxActive, shortSlice, mediumSlice, longSlice,
                    xLongSlice, HARD_WEIGHTS);
        }
    }

    private static Level buildRecord(
            String id, String name, String difficulty,
            int durationSeconds, double spawnRate, int fishQuota,
            int baseSpeed, int maxActive,
            List<String> shortW, List<String> medW, List<String> longW,
            List<String> xLongW,
            VariantWeights weights) {

        Words wordsByLength = new Words(
                List.copyOf(shortW),
                List.copyOf(medW),
                List.copyOf(longW),
                List.copyOf(xLongW)
        );
        List<String> words = Stream.of(shortW, medW, longW, xLongW)
                .flatMap(List::stream)
                .toList();

        return new Level(id, name, difficulty, durationSeconds, spawnRate,
                fishQuota, baseSpeed, maxActive, words, wordsByLength, weights);
    }

    // ------------------------------------------------------------------
    // Utility
    // ------------------------------------------------------------------

    private static List<String> shuffleCopy(List<String> src, long seed) {
        List<String> copy = new ArrayList<>(src);
        Collections.shuffle(copy, new Random(seed));
        return copy;
    }
}
