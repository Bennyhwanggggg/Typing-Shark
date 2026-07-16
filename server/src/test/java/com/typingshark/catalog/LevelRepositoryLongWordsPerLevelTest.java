package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Asserts that every level (including easy) has at least 5 long words in its
 * {@code wordsByLength.long} bucket, and that medium/hard levels have at least
 * 4 xlong words. Easy levels intentionally have NO xlong words (10–12 char
 * words) to keep the beginner curve gentle.
 */
class LevelRepositoryLongWordsPerLevelTest {

    private final LevelRepository repository = new LevelRepository();

    @Test
    void every_level_has_at_least_5_long_words() {
        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            int longCount = level.wordsByLength().longWords().size();
            assertThat(longCount)
                    .as("level-%d must have >= 5 long words; got %d", n, longCount)
                    .isGreaterThanOrEqualTo(5);
        }
    }

    @Test
    void every_long_word_in_every_level_is_7_to_9_chars() {
        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            for (String word : level.wordsByLength().longWords()) {
                assertThat(word.length())
                        .as("level-%d long word '%s' must be 7-9 chars", n, word)
                        .isBetween(7, 9);
            }
        }
    }

    @Test
    void easy_levels_have_no_xlong_words() {
        for (int n = 1; n <= 10; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            assertThat(level.wordsByLength().xlongWords())
                    .as("easy level-%d should have no xlong words (gentle curve)", n)
                    .isEmpty();
        }
    }

    @Test
    void medium_and_hard_levels_have_at_least_4_xlong_words() {
        for (int n = 11; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            int xlongCount = level.wordsByLength().xlongWords().size();
            assertThat(xlongCount)
                    .as("level-%d must have >= 4 xlong words; got %d", n, xlongCount)
                    .isGreaterThanOrEqualTo(4);
        }
    }

    @Test
    void every_xlong_word_in_every_level_is_10_to_12_chars() {
        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            for (String word : level.wordsByLength().xlongWords()) {
                assertThat(word.length())
                        .as("level-%d xlong word '%s' must be 10-12 chars", n, word)
                        .isBetween(10, 12);
            }
        }
    }
}
