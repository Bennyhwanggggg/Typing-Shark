package com.typingshark.catalog;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Validates the {@link MasterWordList} against the constraints in the Levels
 * &amp; Progression spec.
 */
class MasterWordListTest {

    @Test
    void shortWords_matchPatternAndLengthBucket() {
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
    void mediumWords_matchPatternAndLengthBucket() {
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
    void longWords_matchPatternAndLengthBucket() {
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
    void xLongWords_matchPatternAndLengthBucket() {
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
    void totalWordCount_atLeast600() {
        int total = MasterWordList.SHORT.size()
                + MasterWordList.MEDIUM.size()
                + MasterWordList.LONG.size()
                + MasterWordList.XLONG.size();
        assertThat(total)
                .as("Total word count must be >= 1600")
                .isGreaterThanOrEqualTo(1600);
    }

    @Test
    void shortWords_noDuplicatesWithinBucket() {
        List<String> words = MasterWordList.SHORT;
        Set<String> unique = new HashSet<>(words);
        assertThat(unique.size())
                .as("SHORT bucket must not contain duplicates")
                .isEqualTo(words.size());
    }

    @Test
    void mediumWords_noDuplicatesWithinBucket() {
        List<String> words = MasterWordList.MEDIUM;
        Set<String> unique = new HashSet<>(words);
        assertThat(unique.size())
                .as("MEDIUM bucket must not contain duplicates")
                .isEqualTo(words.size());
    }

    @Test
    void longWords_noDuplicatesWithinBucket() {
        List<String> words = MasterWordList.LONG;
        Set<String> unique = new HashSet<>(words);
        assertThat(unique.size())
                .as("LONG bucket must not contain duplicates")
                .isEqualTo(words.size());
    }

    @Test
    void xLongWords_noDuplicatesWithinBucket() {
        List<String> words = MasterWordList.XLONG;
        Set<String> unique = new HashSet<>(words);
        assertThat(unique.size())
                .as("XLONG bucket must not contain duplicates")
                .isEqualTo(words.size());
    }

    @Test
    void allWords_globallyUnique() {
        List<String> all = Stream.of(
                MasterWordList.SHORT,
                MasterWordList.MEDIUM,
                MasterWordList.LONG,
                MasterWordList.XLONG)
                .flatMap(List::stream)
                .toList();
        Set<String> unique = new HashSet<>(all);
        assertThat(unique.size())
                .as("All words must be globally unique across all four buckets")
                .isEqualTo(all.size());
    }

    @Test
    void lists_areImmutable() {
        assertThat(MasterWordList.SHORT.getClass().getSimpleName())
                .as("SHORT should be immutable (List.copyOf)")
                .doesNotContain("ArrayList");
        assertThat(MasterWordList.MEDIUM.getClass().getSimpleName())
                .as("MEDIUM should be immutable (List.copyOf)")
                .doesNotContain("ArrayList");
        assertThat(MasterWordList.LONG.getClass().getSimpleName())
                .as("LONG should be immutable (List.copyOf)")
                .doesNotContain("ArrayList");
        assertThat(MasterWordList.XLONG.getClass().getSimpleName())
                .as("XLONG should be immutable (List.copyOf)")
                .doesNotContain("ArrayList");
    }
}
