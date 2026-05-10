package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class LevelRepository {

    private final Map<String, Level> levels;

    public LevelRepository() {
        Level level1 = new Level(
                "level-1",
                "Surface Shallows 1",
                60,
                0.8,
                List.of(
                        "shark", "fish", "swim", "dive", "kelp",
                        "reef", "wave", "sand", "salt", "blue",
                        "deep", "calm", "tide", "fin", "gill",
                        "coral", "ocean", "beach", "ship", "boat",
                        "sail", "crab", "eel", "ray", "seal",
                        "shell", "surf", "foam", "pearl", "whale",
                        "jelly", "octopus", "splash", "anchor", "harbor",
                        "marine", "bubble", "wreck", "drift", "lagoon"
                )
        );
        levels = Map.of("level-1", level1);
    }

    public Optional<Level> findById(String id) {
        return Optional.ofNullable(levels.get(id));
    }
}
