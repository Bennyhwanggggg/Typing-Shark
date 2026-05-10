package com.typingshark.catalog.dto;

import java.util.List;

public record Level(
        String id,
        String name,
        int durationSeconds,
        double spawnRate,
        List<String> words
) {}
