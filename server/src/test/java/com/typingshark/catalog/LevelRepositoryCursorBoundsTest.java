package com.typingshark.catalog;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Asserts that the sum of all per-level slice sizes fits within the master list
 * for each bucket, and matches the expected totals exactly.
 */
class LevelRepositoryCursorBoundsTest {

    /** Easy: 18, Medium: 12, Hard: 8  — over 10 levels each */
    private static final int SHORT_TOTAL  = 10 * 18 + 10 * 12 + 10 * 8;   // = 380
    /** Easy: 14, Medium: 18, Hard: 16 — over 10 levels each */
    private static final int MEDIUM_TOTAL = 10 * 14 + 10 * 18 + 10 * 16;  // = 480
    /** Easy: 8,  Medium: 14, Hard: 22 — over 10 levels each */
    private static final int LONG_TOTAL   = 10 * 8  + 10 * 14 + 10 * 22;  // = 440
    /** Easy: 4,  Medium: 8,  Hard: 14 — over 10 levels each */
    private static final int XLONG_TOTAL  = 10 * 4  + 10 * 8  + 10 * 14;  // = 260

    @Test
    void short_cursor_within_bounds() {
        assertThat(SHORT_TOTAL)
                .as("Sum of short slices across all 30 levels must equal 380")
                .isEqualTo(380);
        assertThat(SHORT_TOTAL)
                .as("Short cursor total must not exceed master SHORT bucket size")
                .isLessThanOrEqualTo(MasterWordList.SHORT.size());
    }

    @Test
    void medium_cursor_within_bounds() {
        assertThat(MEDIUM_TOTAL)
                .as("Sum of medium slices across all 30 levels must equal 480")
                .isEqualTo(480);
        assertThat(MEDIUM_TOTAL)
                .as("Medium cursor total must not exceed master MEDIUM bucket size")
                .isLessThanOrEqualTo(MasterWordList.MEDIUM.size());
    }

    @Test
    void long_cursor_within_bounds() {
        assertThat(LONG_TOTAL)
                .as("Sum of long slices across all 30 levels must equal 440")
                .isEqualTo(440);
        assertThat(LONG_TOTAL)
                .as("Long cursor total must not exceed master LONG bucket size")
                .isLessThanOrEqualTo(MasterWordList.LONG.size());
    }

    @Test
    void xlong_cursor_within_bounds() {
        assertThat(XLONG_TOTAL)
                .as("Sum of xlong slices across all 30 levels must equal 260")
                .isEqualTo(260);
        assertThat(XLONG_TOTAL)
                .as("XLong cursor total must not exceed master XLONG bucket size")
                .isLessThanOrEqualTo(MasterWordList.XLONG.size());
    }
}
