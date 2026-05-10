package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import com.typingshark.catalog.dto.LevelSummary;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * REST controller for the level catalog.
 *
 * <ul>
 *   <li>{@code GET /api/levels}      – list of 30 level summaries (id, name,
 *       difficulty, fishQuota)</li>
 *   <li>{@code GET /api/levels/{id}} – full level with all fields including
 *       {@code wordsByLength} and {@code variantWeights}</li>
 * </ul>
 */
@RestController
@RequestMapping("/api/levels")
public class LevelController {

    private final LevelService levelService;

    public LevelController(LevelService levelService) {
        this.levelService = levelService;
    }

    @GetMapping
    public ResponseEntity<List<LevelSummary>> listLevels() {
        List<LevelSummary> summaries = levelService.findAll().stream()
                .map(l -> new LevelSummary(l.id(), l.name(), l.difficulty(), l.fishQuota()))
                .toList();
        return ResponseEntity.ok(summaries);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Level> getLevel(@PathVariable String id) {
        return levelService.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
