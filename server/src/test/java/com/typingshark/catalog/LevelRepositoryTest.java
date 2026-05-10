package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Plain unit test (no Spring context) that validates the real LevelRepository
 * word list against the constraints in the Levels &amp; Progression spec.
 */
class LevelRepositoryTest {

    private final LevelRepository repository = new LevelRepository();
    private final LevelService service = new LevelService(repository);

    @Test
    void getLevel_returnsVariedWordList() {
        Optional<Level> opt = service.findById("level-1");
        assertThat(opt).isPresent();
        Level level1 = opt.get();

        List<String> words = level1.words();

        // Must have at least 60 words
        assertThat(words.size())
                .as("word list should contain at least 60 words")
                .isGreaterThanOrEqualTo(60);

        // Every word must be lowercase a-z only
        for (String word : words) {
            assertThat(word)
                    .as("word '%s' must match ^[a-z]+$", word)
                    .matches("^[a-z]+$");
        }

        // No duplicates
        assertThat(new HashSet<>(words).size())
                .as("word list must not contain duplicates")
                .isEqualTo(words.size());
    }
}
