package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(LevelController.class)
class LevelControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private LevelService levelService;

    @Test
    void getLevel_found_returns200WithIdAndWords() throws Exception {
        Level level = new Level("level-1", "Surface Shallows 1", 60, 0.8,
                List.of("shark", "fish", "swim"));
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
}
