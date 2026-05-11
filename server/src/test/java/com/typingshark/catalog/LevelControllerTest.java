package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import com.typingshark.catalog.dto.VariantWeights;
import com.typingshark.catalog.dto.Words;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(LevelController.class)
class LevelControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private LevelService levelService;

    // ------------------------------------------------------------------
    // GET /api/levels/{id} — existing tests updated for new schema
    // ------------------------------------------------------------------

    @Test
    void getLevel_found_returns200WithIdAndWords() throws Exception {
        Level level = makeLevel("level-1", "Surface Shallows 1", "easy", 15);
        when(levelService.findById("level-1")).thenReturn(Optional.of(level));

        mockMvc.perform(get("/api/levels/level-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("level-1"))
                .andExpect(jsonPath("$.words").isArray())
                .andExpect(jsonPath("$.words[0]").value("shark"));
    }

    @Test
    void getLevel_missing_returns404() throws Exception {
        when(levelService.findById("missing")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/levels/missing"))
                .andExpect(status().isNotFound());
    }

    @Test
    void getLevel_level99_returns404() throws Exception {
        when(levelService.findById("level-99")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/levels/level-99"))
                .andExpect(status().isNotFound());
    }

    @Test
    void getLevel_level15_returnsMediumWithWordsByLengthAndVariantWeights() throws Exception {
        Level level = makeLevel("level-15", "Reef Run 5", "medium", 33);
        when(levelService.findById("level-15")).thenReturn(Optional.of(level));

        mockMvc.perform(get("/api/levels/level-15"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.difficulty").value("medium"))
                .andExpect(jsonPath("$.wordsByLength").exists())
                .andExpect(jsonPath("$.wordsByLength.short").isArray())
                .andExpect(jsonPath("$.wordsByLength.medium").isArray())
                .andExpect(jsonPath("$.wordsByLength.long").isArray())
                .andExpect(jsonPath("$.variantWeights").exists())
                .andExpect(jsonPath("$.variantWeights.blueShark").exists())
                .andExpect(jsonPath("$.variantWeights.orangeShark").exists())
                .andExpect(jsonPath("$.variantWeights.greenShark").exists())
                .andExpect(jsonPath("$.variantWeights.jelly").exists())
                .andExpect(jsonPath("$.variantWeights.piranha").exists());
    }

    // ------------------------------------------------------------------
    // GET /api/levels — list endpoint
    // ------------------------------------------------------------------

    @Test
    void listLevels_returns200WithAllThirtyEntries() throws Exception {
        List<Level> thirtyLevels = IntStream.rangeClosed(1, 30)
                .mapToObj(n -> makeLevel("level-" + n, "Level " + n,
                        n <= 10 ? "easy" : n <= 20 ? "medium" : "hard",
                        n * 2))
                .toList();
        when(levelService.findAll()).thenReturn(thirtyLevels);

        mockMvc.perform(get("/api/levels"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(30))
                .andExpect(jsonPath("$[0].id").value("level-1"))
                .andExpect(jsonPath("$[0].name").exists())
                .andExpect(jsonPath("$[0].difficulty").exists())
                .andExpect(jsonPath("$[0].fishQuota").exists());
    }

    @Test
    void listLevels_summaryDoesNotIncludeWordsList() throws Exception {
        List<Level> thirtyLevels = IntStream.rangeClosed(1, 30)
                .mapToObj(n -> makeLevel("level-" + n, "Level " + n,
                        n <= 10 ? "easy" : n <= 20 ? "medium" : "hard",
                        n * 2))
                .toList();
        when(levelService.findAll()).thenReturn(thirtyLevels);

        // The summary endpoint returns LevelSummary, which has no 'words' field
        mockMvc.perform(get("/api/levels"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].words").doesNotExist());
    }

    // ------------------------------------------------------------------
    // Helper
    // ------------------------------------------------------------------

    private static Level makeLevel(String id, String name, String difficulty, int quota) {
        Words words = new Words(
                List.of("shark", "swim", "fish", "dive"),
                List.of("coral", "ocean", "beach"),
                List.of("current", "dolphin"),
                List.of("underwater", "lighthouse", "breakwater", "wavelength")
        );
        VariantWeights weights = new VariantWeights(0.45, 0.10, 0.20, 0.05, 0.20);
        List<String> flat = List.of("shark", "swim", "fish", "dive",
                "coral", "ocean", "beach", "current", "dolphin",
                "underwater", "lighthouse", "breakwater", "wavelength");
        return new Level(id, name, difficulty, 60, 0.6,
                quota, 60, 4, flat, words, weights);
    }
}
