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
 * difficulty formula in the Levels &amp; Progression spec (round-1.md).
 *
 * <p>Difficulty tiers:
 * <ul>
 *   <li>Easy   (levels 1–10)  – Surface Shallows</li>
 *   <li>Medium (levels 11–20) – Reef Run</li>
 *   <li>Hard   (levels 21–30) – Twilight Trench</li>
 * </ul>
 */
@Repository
public class LevelRepository {

    // Per-tier word-pool sizes drawn from each master bucket.
    private static final int EASY_SHORT = 20;
    private static final int EASY_MEDIUM = 10;
    private static final int EASY_LONG = 4;

    private static final int MED_SHORT = 12;
    private static final int MED_MEDIUM = 20;
    private static final int MED_LONG = 10;

    private static final int HARD_SHORT = 6;
    private static final int HARD_MEDIUM = 14;
    private static final int HARD_LONG = 18;

    // Variant weights per tier
    private static final VariantWeights EASY_WEIGHTS =
            new VariantWeights(0.45, 0.10, 0.20, 0.05, 0.20);
    private static final VariantWeights MEDIUM_WEIGHTS =
            new VariantWeights(0.20, 0.30, 0.25, 0.10, 0.15);
    private static final VariantWeights HARD_WEIGHTS =
            new VariantWeights(0.10, 0.45, 0.20, 0.15, 0.10);

    private final Map<String, Level> levels;

    public LevelRepository() {
        Map<String, Level> map = new HashMap<>();

        for (int n = 1; n <= 30; n++) {
            Level level = buildLevel(n);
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
    // Private helpers
    // ------------------------------------------------------------------

    private static Level buildLevel(int n) {
        String id = "level-" + n;
        long seed = (long) n * 7919L;

        if (n <= 10) {
            return buildEasyLevel(n, id, seed);
        } else if (n <= 20) {
            return buildMediumLevel(n, id, seed);
        } else {
            return buildHardLevel(n, id, seed);
        }
    }

    private static Level buildEasyLevel(int n, String id, long seed) {
        // n is 1-based within the full list; tier index is n-1 (0..9)
        int ti = n - 1;
        String name = "Surface Shallows " + n;
        double spawnRate = 0.6 + ti * 0.04;
        int baseSpeed = 60 + ti * 5;
        int fishQuota = 15 + ti * 2;
        int durationSeconds = 60;
        int maxActive = 4 + ti / 3;

        List<String> shortW = deterministicSlice(MasterWordList.SHORT, seed, EASY_SHORT);
        List<String> medW = deterministicSlice(MasterWordList.MEDIUM, seed + 1L, EASY_MEDIUM);
        List<String> longW = deterministicSlice(MasterWordList.LONG, seed + 2L, EASY_LONG);

        return buildRecord(id, name, "easy", durationSeconds, spawnRate, fishQuota,
                baseSpeed, maxActive, shortW, medW, longW, EASY_WEIGHTS);
    }

    private static Level buildMediumLevel(int n, String id, long seed) {
        // tier index 0..9 for levels 11-20
        int ti = n - 11;
        String name = "Reef Run " + (ti + 1);
        double spawnRate = 1.0 + ti * 0.04;
        int baseSpeed = 90 + ti * 5;
        int fishQuota = 25 + ti * 2;
        int durationSeconds = 75;
        int maxActive = 6;

        List<String> shortW = deterministicSlice(MasterWordList.SHORT, seed, MED_SHORT);
        List<String> medW = deterministicSlice(MasterWordList.MEDIUM, seed + 1L, MED_MEDIUM);
        List<String> longW = deterministicSlice(MasterWordList.LONG, seed + 2L, MED_LONG);

        return buildRecord(id, name, "medium", durationSeconds, spawnRate, fishQuota,
                baseSpeed, maxActive, shortW, medW, longW, MEDIUM_WEIGHTS);
    }

    private static Level buildHardLevel(int n, String id, long seed) {
        // tier index 0..9 for levels 21-30
        int ti = n - 21;
        String name = "Twilight Trench " + (ti + 1);
        double spawnRate = 1.4 + ti * 0.04;
        int baseSpeed = 130 + ti * 5;
        int fishQuota = 40 + ti * 2;
        int durationSeconds = 90;
        int maxActive = 8;

        List<String> shortW = deterministicSlice(MasterWordList.SHORT, seed, HARD_SHORT);
        List<String> medW = deterministicSlice(MasterWordList.MEDIUM, seed + 1L, HARD_MEDIUM);
        List<String> longW = deterministicSlice(MasterWordList.LONG, seed + 2L, HARD_LONG);

        return buildRecord(id, name, "hard", durationSeconds, spawnRate, fishQuota,
                baseSpeed, maxActive, shortW, medW, longW, HARD_WEIGHTS);
    }

    private static Level buildRecord(
            String id, String name, String difficulty,
            int durationSeconds, double spawnRate, int fishQuota,
            int baseSpeed, int maxActive,
            List<String> shortW, List<String> medW, List<String> longW,
            VariantWeights weights) {

        Words wordsByLength = new Words(
                List.copyOf(shortW),
                List.copyOf(medW),
                List.copyOf(longW)
        );
        List<String> words = Stream.of(shortW, medW, longW)
                .flatMap(List::stream)
                .toList();

        return new Level(id, name, difficulty, durationSeconds, spawnRate,
                fishQuota, baseSpeed, maxActive, words, wordsByLength, weights);
    }

    /**
     * Deterministically shuffles {@code source} using a seeded {@link Random}
     * and returns the first {@code count} elements.
     */
    private static List<String> deterministicSlice(
            List<String> source, long seed, int count) {
        List<String> copy = new ArrayList<>(source);
        Collections.shuffle(copy, new Random(seed));
        return List.copyOf(copy.subList(0, Math.min(count, copy.size())));
    }
}
