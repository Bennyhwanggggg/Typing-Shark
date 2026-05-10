package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Asserts that building {@link LevelRepository} twice yields identical results,
 * proving the seeded shuffle is deterministic across JVM invocations.
 */
class LevelRepositoryDeterminismTest {

    @Test
    void build_twice_same_words() {
        LevelRepository repo1 = new LevelRepository();
        LevelRepository repo2 = new LevelRepository();

        Level level15a = repo1.findById("level-15").orElseThrow();
        Level level15b = repo2.findById("level-15").orElseThrow();

        assertThat(level15a.words())
                .as("level-15 words must be identical across two LevelRepository instantiations")
                .isEqualTo(level15b.words());

        assertThat(level15a.wordsByLength().shortWords())
                .as("level-15 short wordsByLength must be identical")
                .isEqualTo(level15b.wordsByLength().shortWords());

        assertThat(level15a.wordsByLength().mediumWords())
                .as("level-15 medium wordsByLength must be identical")
                .isEqualTo(level15b.wordsByLength().mediumWords());

        assertThat(level15a.wordsByLength().longWords())
                .as("level-15 long wordsByLength must be identical")
                .isEqualTo(level15b.wordsByLength().longWords());
    }
}
