package com.typingshark.catalog.dto;

/**
 * Lightweight summary DTO returned by {@code GET /api/levels}.
 * Contains only metadata — not the word lists — to keep the payload small.
 */
public record LevelSummary(
        String id,
        String name,
        String difficulty,
        int fishQuota
) {}
