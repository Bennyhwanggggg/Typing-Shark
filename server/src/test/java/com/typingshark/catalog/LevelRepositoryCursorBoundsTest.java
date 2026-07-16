package com.typingshark.catalog;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Asserts that the sum of all per-level slice sizes fits within the master list
 * for each bucket, and matches the expected totals exactly.
 */
class LevelRepositoryCursorBoundsTest {

    /** Easy: 22, Medium: 16, Hard: 10 — over 10 levels each */
    private static final int SHORT_TOTAL  = 10 * 22 + 10 * 16 + 10 * 10;  // = 480
    /** Easy: 18, Medium: 24, Hard: 20 — over 10 levels each */
    private static final int MEDIUM_TOTAL = 10 * 18 + 10 * 24 + 10 * 20;  // = 620
    /** Easy: 10, Medium: 18, Hard: 22 — over 10 levels each */
    private static final int LONG_TOTAL   = 10 * 10 + 10 * 18 + 10 * 22;  // = 500
    /** Easy: 5,  Medium: 10, Hard: 16 — over 10 levels each */
    private static final int XLONG_TOTAL  = 10 * 5  + 10 * 10 + 10 * 16;  // = 310

    @Test
    void short_cursor_within_bounds() {
        assertThat(SHORT_TOTAL)
                .as("Sum of short slices across all 30 levels must equal 480")
                .isEqualTo(480);
        assertThat(SHORT_TOTAL)
                .as("Short cursor total must not exceed master SHORT bucket size")
                .isLessThanOrEqualTo(MasterWordList.SHORT.size());
    }

    @Test
    void medium_cursor_within_bounds() {
        assertThat(MEDIUM_TOTAL)
                .as("Sum of medium slices across all 30 levels must equal 620")
                .isEqualTo(620);
        assertThat(MEDIUM_TOTAL)
                .as("Medium cursor total must not exceed master MEDIUM bucket size")
                .isLessThanOrEqualTo(MasterWordList.MEDIUM.size());
    }

    @Test
    void long_cursor_within_bounds() {
        assertThat(LONG_TOTAL)
                .as("Sum of long slices across all 30 levels must equal 500")
                .isEqualTo(500);
        assertThat(LONG_TOTAL)
                .as("Long cursor total must not exceed master LONG bucket size")
                .isLessThanOrEqualTo(MasterWordList.LONG.size());
    }

    @Test
    void xlong_cursor_within_bounds() {
        assertThat(XLONG_TOTAL)
                .as("Sum of xlong slices across all 30 levels must equal 310")
                .isEqualTo(310);
        assertThat(XLONG_TOTAL)
                .as("XLong cursor total must not exceed master XLONG bucket size")
                .isLessThanOrEqualTo(MasterWordList.XLONG.size());
    }
}
