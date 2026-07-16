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
 *   <li>Easy   (1–10)  – Surface Shallows – 22/18/10/0 (short/med/long/xlong)</li>
 *   <li>Medium (11–20) – Reef Run         – 16/24/18/6</li>
 *   <li>Hard   (21–30) – Twilight Trench  – 10/20/22/10</li>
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
        List<String> xlongShuffled  = shuffleCopy(MasterWordList.XLONG,  SHUFFLE_SEED + 3);

        int shortCursor = 0;
        int mediumCursor = 0;
        int longCursor = 0;
        int xlongCursor = 0;
        Map<String, Level> map = new HashMap<>();

        for (int n = 1; n <= 30; n++) {
            final int shortN = sliceShort(n);
            final int mediumN = sliceMedium(n);
            final int longN = sliceLong(n);
            final int xlongN = sliceXlong(n);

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
            if (xlongCursor + xlongN > xlongShuffled.size()) {
                throw new IllegalStateException(
                    "XLONG bucket exhausted at level " + n + ": need " + xlongN
                    + " but only " + (xlongShuffled.size() - xlongCursor) + " remain");
            }

            final List<String> shortSlice =
                    List.copyOf(shortShuffled.subList(shortCursor, shortCursor + shortN));
            final List<String> mediumSlice =
                    List.copyOf(mediumShuffled.subList(mediumCursor, mediumCursor + mediumN));
            final List<String> longSlice =
                    List.copyOf(longShuffled.subList(longCursor, longCursor + longN));
            final List<String> xlongSlice =
                    List.copyOf(xlongShuffled.subList(xlongCursor, xlongCursor + xlongN));

            shortCursor += shortN;
            mediumCursor += mediumN;
            longCursor += longN;
            xlongCursor += xlongN;

            Level level = buildLevel(n, shortSlice, mediumSlice, longSlice, xlongSlice);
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

    // Per-level word-pool sizes. Larger than before so each level draws from a
    // wider, more varied vocabulary (more distinct words seen per session), and
    // so even Easy levels mix in a healthy amount of longer words. Totals over
    // 30 levels stay within the master buckets (see LevelRepositoryCursorBoundsTest):
    //   short  480 / 680, medium 620 / 900, long 500 / 521, xlong 310 / 335.

    /** Short-word pool size for level n. */
    private static int sliceShort(int n) {
        return n <= 10 ? 22 : n <= 20 ? 16 : 10;
    }

    /** Medium-word pool size for level n. */
    private static int sliceMedium(int n) {
        return n <= 10 ? 18 : n <= 20 ? 24 : 20;
    }

    /** Long-word pool size for level n. */
    private static int sliceLong(int n) {
        return n <= 10 ? 10 : n <= 20 ? 18 : 22;
    }

    /** XLong-word pool size for level n (10–12 char words). Easy levels get
     *  none — beginners shouldn't face 10–12 char words, and it keeps the early
     *  curve gentle; medium/hard introduce them for challenge. */
    private static int sliceXlong(int n) {
        return n <= 10 ? 0 : n <= 20 ? 6 : 10;
    }

    // ------------------------------------------------------------------
    // Level builder
    // ------------------------------------------------------------------

    private static Level buildLevel(int n, List<String> shortSlice,
                                    List<String> mediumSlice, List<String> longSlice,
                                    List<String> xlongSlice) {
        String id = "level-" + n;

        // Difficulty curve (reshaped change 0021): gentler start and a smoother,
        // near-continuous ramp across all 30 levels so there is no cliff at tier
        // boundaries. Speed rises ~+3 px/s per level throughout (38 → ~122),
        // spawn rate climbs slowly (0.35 → ~1.17 fish/s), and quota grows in
        // small steps. Compared with the old curve every lever is lower and the
        // easy/medium/hard seams line up instead of jumping.
        if (n <= 10) {
            // Easy — Surface Shallows: very slow, lots of time to type.
            int ti = n - 1;                         // 0..9
            String name = "Surface Shallows " + n;
            double spawnRate = 0.35 + ti * 0.025;   // 0.35 → 0.58 fish/s
            int baseSpeed = 38 + ti * 3;            // 38 → 65 px/s
            int fishQuota = 10 + ti * 2;            // 10 → 28
            int durationSeconds = 60;
            int maxActive = 3 + ti / 4;             // 3 → 5
            return buildRecord(id, name, "easy", durationSeconds, spawnRate,
                    fishQuota, baseSpeed, maxActive, shortSlice, mediumSlice, longSlice,
                    xlongSlice, EASY_WEIGHTS);

        } else if (n <= 20) {
            // Medium — Reef Run: picks up smoothly from where Easy left off.
            int ti = n - 11;                        // 0..9
            String name = "Reef Run " + (ti + 1);
            double spawnRate = 0.60 + ti * 0.03;    // 0.60 → 0.87 fish/s
            int baseSpeed = 68 + ti * 3;            // 68 → 95 px/s
            int fishQuota = 20 + ti * 2;            // 20 → 38
            int durationSeconds = 75;
            int maxActive = 5 + ti / 5;             // 5 → 6
            return buildRecord(id, name, "medium", durationSeconds, spawnRate,
                    fishQuota, baseSpeed, maxActive, shortSlice, mediumSlice, longSlice,
                    xlongSlice, MEDIUM_WEIGHTS);

        } else {
            // Hard — Twilight Trench: demanding but fair; tops out at ~122 px/s.
            int ti = n - 21;                        // 0..9
            String name = "Twilight Trench " + (ti + 1);
            double spawnRate = 0.90 + ti * 0.03;    // 0.90 → 1.17 fish/s
            int baseSpeed = 95 + ti * 3;            // 95 → 122 px/s
            int fishQuota = 32 + ti * 2;            // 32 → 50
            int durationSeconds = 90;
            int maxActive = 7 + ti / 5;             // 7 → 8
            return buildRecord(id, name, "hard", durationSeconds, spawnRate,
                    fishQuota, baseSpeed, maxActive, shortSlice, mediumSlice, longSlice,
                    xlongSlice, HARD_WEIGHTS);
        }
    }

    private static Level buildRecord(
            String id, String name, String difficulty,
            int durationSeconds, double spawnRate, int fishQuota,
            int baseSpeed, int maxActive,
            List<String> shortW, List<String> medW, List<String> longW,
            List<String> xlongW,
            VariantWeights weights) {

        Words wordsByLength = new Words(
                List.copyOf(shortW),
                List.copyOf(medW),
                List.copyOf(longW),
                List.copyOf(xlongW)
        );
        List<String> words = Stream.of(shortW, medW, longW, xlongW)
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
