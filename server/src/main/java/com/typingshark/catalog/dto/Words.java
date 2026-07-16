package com.typingshark.catalog.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/**
 * Word buckets for a level, keyed by length tier.
 *
 * <p>The field names {@code short}, {@code medium}, {@code long}, and
 * {@code xlong} are Java reserved keywords or restricted identifiers, so we
 * use innocuous field names and map them via {@code @JsonProperty}.
 */
public record Words(
        @JsonProperty("short") List<String> shortWords,
        @JsonProperty("medium") List<String> mediumWords,
        @JsonProperty("long") List<String> longWords,
        @JsonProperty("xlong") List<String> xlongWords
) {}
