package com.typingshark.catalog.dto;

import java.util.List;

/**
 * Full level descriptor returned by {@code GET /api/levels/{id}}.
 *
 * <p>The {@code words} field is the legacy flat union of all length buckets and
 * is kept for backward compatibility.  New clients should use
 * {@code wordsByLength} instead.
 */
public record Level(
        String id,
        String name,
        String difficulty,
        int durationSeconds,
        double spawnRate,
        int fishQuota,
        int baseSpeed,
        int maxActive,
        List<String> words,
        Words wordsByLength,
        VariantWeights variantWeights
) {}
