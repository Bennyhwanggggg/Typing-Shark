package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Asserts strict cross-level word uniqueness: every word in the master list
 * appears in at most one level across all 30 levels.
 */
class LevelRepositoryCrossLevelUniquenessTest {

    private final LevelRepository repository = new LevelRepository();

    @Test
    void every_word_appears_in_at_most_one_level() {
        // Track which level each word first appears in
        Map<String, Integer> wordToLevel = new HashMap<>();
        List<String> violations = new ArrayList<>();

        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            for (String word : level.words()) {
                if (wordToLevel.containsKey(word)) {
                    violations.add("Word '" + word + "' appeared in levels "
                            + wordToLevel.get(word) + " and " + n);
                } else {
                    wordToLevel.put(word, n);
                }
            }
        }

        assertThat(violations)
                .as("No word should appear in more than one level")
                .isEmpty();
    }
}
