package com.typingshark.catalog.dto;

/**
 * Weighted spawn shares for each creature variant in a level.
 * All five values must sum to 1.0.
 */
public record VariantWeights(
        double blueShark,
        double orangeShark,
        double greenShark,
        double jelly,
        double piranha
) {}
