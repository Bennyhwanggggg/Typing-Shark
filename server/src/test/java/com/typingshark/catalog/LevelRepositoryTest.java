package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/**
 * Plain unit tests (no Spring context) for {@link LevelRepository}.
 */
class LevelRepositoryTest {

    private final LevelRepository repository = new LevelRepository();
    private final LevelService service = new LevelService(repository);

    // ------------------------------------------------------------------
    // 30 levels exist
    // ------------------------------------------------------------------

    @Test
    void allThirtyLevelsExist() {
        for (int n = 1; n <= 30; n++) {
            assertThat(repository.findById("level-" + n))
                    .as("level-%d should exist", n)
                    .isPresent();
        }
    }

    @Test
    void noLevelBeyond30() {
        assertThat(repository.findById("level-31")).isEmpty();
        assertThat(repository.findById("level-0")).isEmpty();
        assertThat(repository.findById("level-99")).isEmpty();
    }

    // ------------------------------------------------------------------
    // Difficulty strings per tier
    // ------------------------------------------------------------------

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 5, 10})
    void easyLevelHasDifficultyEasy(int n) {
        Level level = repository.findById("level-" + n).orElseThrow();
        assertThat(level.difficulty()).isEqualTo("easy");
    }

    @ParameterizedTest
    @ValueSource(ints = {11, 15, 20})
    void mediumLevelHasDifficultyMedium(int n) {
        Level level = repository.findById("level-" + n).orElseThrow();
        assertThat(level.difficulty()).isEqualTo("medium");
    }

    @ParameterizedTest
    @ValueSource(ints = {21, 25, 30})
    void hardLevelHasDifficultyHard(int n) {
        Level level = repository.findById("level-" + n).orElseThrow();
        assertThat(level.difficulty()).isEqualTo("hard");
    }

    // ------------------------------------------------------------------
    // No duplicate words within a single level
    // ------------------------------------------------------------------

    @Test
    void eachLevel_noDuplicateWords() {
        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            List<String> words = level.words();
            Set<String> unique = new HashSet<>(words);
            assertThat(unique.size())
                    .as("level-%d must not contain duplicate words", n)
                    .isEqualTo(words.size());
        }
    }

    // ------------------------------------------------------------------
    // All level words come from the master list
    // ------------------------------------------------------------------

    @Test
    void eachLevel_wordsAreSubsetOfMasterList() {
        Set<String> master = new HashSet<>();
        master.addAll(MasterWordList.SHORT);
        master.addAll(MasterWordList.MEDIUM);
        master.addAll(MasterWordList.LONG);
        master.addAll(MasterWordList.XLONG);

        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            for (String word : level.words()) {
                assertThat(master)
                        .as("level-%d word '%s' must come from master list", n, word)
                        .contains(word);
            }
        }
    }

    // ------------------------------------------------------------------
    // fishQuota grows monotonically within each tier
    // ------------------------------------------------------------------

    @Test
    void easyTier_fishQuotaMonotonicallyIncreasing() {
        int prev = 0;
        for (int n = 1; n <= 10; n++) {
            int quota = repository.findById("level-" + n).orElseThrow().fishQuota();
            assertThat(quota)
                    .as("easy level-%d quota should be > level-%d quota", n, n - 1)
                    .isGreaterThan(prev);
            prev = quota;
        }
    }

    @Test
    void mediumTier_fishQuotaMonotonicallyIncreasing() {
        int prev = 0;
        for (int n = 11; n <= 20; n++) {
            int quota = repository.findById("level-" + n).orElseThrow().fishQuota();
            assertThat(quota)
                    .as("medium level-%d quota should be > level-%d quota", n, n - 1)
                    .isGreaterThan(prev);
            prev = quota;
        }
    }

    @Test
    void hardTier_fishQuotaMonotonicallyIncreasing() {
        int prev = 0;
        for (int n = 21; n <= 30; n++) {
            int quota = repository.findById("level-" + n).orElseThrow().fishQuota();
            assertThat(quota)
                    .as("hard level-%d quota should be > level-%d quota", n, n - 1)
                    .isGreaterThan(prev);
            prev = quota;
        }
    }

    // ------------------------------------------------------------------
    // variantWeights sum to 1.0 for every level
    // ------------------------------------------------------------------

    @Test
    void eachLevel_variantWeightsSumToOne() {
        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            var w = level.variantWeights();
            double sum = w.blueShark() + w.orangeShark() + w.greenShark()
                    + w.jelly() + w.piranha();
            assertThat(sum)
                    .as("level-%d variantWeights must sum to 1.0 ± 0.001", n)
                    .isCloseTo(1.0, within(0.001));
        }
    }

    // ------------------------------------------------------------------
    // wordsByLength and legacy words field consistency
    // ------------------------------------------------------------------

    @Test
    void eachLevel_legacyWordsIsUnionOfBuckets() {
        for (int n = 1; n <= 30; n++) {
            Level level = repository.findById("level-" + n).orElseThrow();
            List<String> union = Stream.of(
                    level.wordsByLength().shortWords(),
                    level.wordsByLength().mediumWords(),
                    level.wordsByLength().longWords(),
                    level.wordsByLength().xLongWords())
                    .flatMap(List::stream)
                    .toList();
            assertThat(level.words())
                    .as("level-%d legacy words must equal union of wordsByLength buckets", n)
                    .containsExactlyElementsOf(union);
        }
    }

    // ------------------------------------------------------------------
    // Named-level test — level names follow the tier pattern
    // ------------------------------------------------------------------

    @Test
    void levelNames_followTierNamingConvention() {
        assertThat(repository.findById("level-1").orElseThrow().name())
                .isEqualTo("Surface Shallows 1");
        assertThat(repository.findById("level-10").orElseThrow().name())
                .isEqualTo("Surface Shallows 10");
        assertThat(repository.findById("level-11").orElseThrow().name())
                .isEqualTo("Reef Run 1");
        assertThat(repository.findById("level-20").orElseThrow().name())
                .isEqualTo("Reef Run 10");
        assertThat(repository.findById("level-21").orElseThrow().name())
                .isEqualTo("Twilight Trench 1");
        assertThat(repository.findById("level-30").orElseThrow().name())
                .isEqualTo("Twilight Trench 10");
    }

    // ------------------------------------------------------------------
    // findAll returns all 30 levels sorted
    // ------------------------------------------------------------------

    @Test
    void findAll_returns30LevelsSorted() {
        List<Level> all = repository.findAll();
        assertThat(all).hasSize(30);
        for (int i = 0; i < all.size(); i++) {
            assertThat(all.get(i).id()).isEqualTo("level-" + (i + 1));
        }
    }

    // ------------------------------------------------------------------
    // Legacy test from original LevelRepositoryTest (kept passing)
    // ------------------------------------------------------------------

    @Test
    void getLevel_returnsVariedWordList() {
        Optional<Level> opt = service.findById("level-1");
        assertThat(opt).isPresent();
        Level level1 = opt.get();

        List<String> words = level1.words();

        assertThat(words.size())
                .as("word list should contain at least 20 words (easy pool)")
                .isGreaterThanOrEqualTo(20);

        for (String word : words) {
            assertThat(word)
                    .as("word '%s' must match ^[a-z]+$", word)
                    .matches("^[a-z]+$");
        }

        assertThat(new HashSet<>(words).size())
                .as("word list must not contain duplicates")
                .isEqualTo(words.size());
    }
}
