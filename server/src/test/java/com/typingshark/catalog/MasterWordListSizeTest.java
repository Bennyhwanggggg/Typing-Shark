package com.typingshark.catalog;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Size, length-range, pattern, and cross-bucket uniqueness checks for
 * {@link MasterWordList} — binding requirements from round-1.md §Final scope.
 */
class MasterWordListSizeTest {

    @Test
    void short_bucket_meets_minimum_and_length() {
        assertThat(MasterWordList.SHORT.size())
                .as("SHORT must have >= 380 entries")
                .isGreaterThanOrEqualTo(380);
        for (String w : MasterWordList.SHORT) {
            assertThat(w)
                    .as("SHORT word '%s' must match ^[a-z]+$", w)
                    .matches("^[a-z]+$");
            assertThat(w.length())
                    .as("SHORT word '%s' must be 3-4 chars", w)
                    .isBetween(3, 4);
        }
    }

    @Test
    void medium_bucket_meets_minimum_and_length() {
        assertThat(MasterWordList.MEDIUM.size())
                .as("MEDIUM must have >= 480 entries")
                .isGreaterThanOrEqualTo(480);
        for (String w : MasterWordList.MEDIUM) {
            assertThat(w)
                    .as("MEDIUM word '%s' must match ^[a-z]+$", w)
                    .matches("^[a-z]+$");
            assertThat(w.length())
                    .as("MEDIUM word '%s' must be 5-6 chars", w)
                    .isBetween(5, 6);
        }
    }

    @Test
    void long_bucket_meets_minimum_and_length() {
        assertThat(MasterWordList.LONG.size())
                .as("LONG must have >= 440 entries")
                .isGreaterThanOrEqualTo(440);
        for (String w : MasterWordList.LONG) {
            assertThat(w)
                    .as("LONG word '%s' must match ^[a-z]+$", w)
                    .matches("^[a-z]+$");
            assertThat(w.length())
                    .as("LONG word '%s' must be 7-9 chars", w)
                    .isBetween(7, 9);
        }
    }

    @Test
    void xlong_bucket_meets_minimum_and_length() {
        assertThat(MasterWordList.XLONG.size())
                .as("XLONG must have >= 150 entries")
                .isGreaterThanOrEqualTo(150);
        for (String w : MasterWordList.XLONG) {
            assertThat(w)
                    .as("XLONG word '%s' must match ^[a-z]+$", w)
                    .matches("^[a-z]+$");
            assertThat(w.length())
                    .as("XLONG word '%s' must be 10-12 chars", w)
                    .isBetween(10, 12);
        }
    }

    @Test
    void no_cross_bucket_dupes() {
        List<String> all = Stream.of(
                MasterWordList.SHORT,
                MasterWordList.MEDIUM,
                MasterWordList.LONG,
                MasterWordList.XLONG)
                .flatMap(List::stream)
                .toList();
        Set<String> unique = new HashSet<>(all);
        assertThat(unique.size())
                .as("Union of all buckets must equal the sum of sizes (no cross-bucket duplicates)")
                .isEqualTo(all.size());
    }

    @Test
    void no_word_longer_than_9_chars_in_long_bucket() {
        for (String w : MasterWordList.SHORT) {
            assertThat(w.length()).as("SHORT word '%s' must be < 10 chars", w).isLessThan(10);
        }
        for (String w : MasterWordList.MEDIUM) {
            assertThat(w.length()).as("MEDIUM word '%s' must be < 10 chars", w).isLessThan(10);
        }
        for (String w : MasterWordList.LONG) {
            assertThat(w.length())
                    .as("LONG word '%s' must be <= 9 chars (no 10+ char words allowed)", w)
                    .isLessThanOrEqualTo(9);
        }
    }

    @Test
    void no_xlong_word_shorter_than_10_or_longer_than_12() {
        for (String w : MasterWordList.XLONG) {
            assertThat(w.length())
                    .as("XLONG word '%s' must be 10-12 chars", w)
                    .isBetween(10, 12);
        }
    }

    @Test
    void total_word_count_at_least_1600() {
        int total = MasterWordList.SHORT.size()
                + MasterWordList.MEDIUM.size()
                + MasterWordList.LONG.size()
                + MasterWordList.XLONG.size();
        assertThat(total)
                .as("Total word count must be >= 1600")
                .isGreaterThanOrEqualTo(1600);
    }
}
