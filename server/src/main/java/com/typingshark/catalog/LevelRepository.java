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
                        "shark", "swim", "fish", "dive", "wave",
                        "kelp", "reef", "salt", "surf", "tide",
                        "tuna", "crab", "eel", "fin", "ink",
                        "jet", "oar", "rod", "oil", "ore",
                        "pier", "ship", "port", "sail", "calm",
                        "deep", "blue", "sea", "ray", "koi",
                        "gill", "sand", "foam", "seal", "wake",
                        "hull", "mast", "bow", "net", "bay",
                        "coral", "ocean", "beach", "river", "brine",
                        "anchor", "harbor", "breeze", "marine", "bubble",
                        "lagoon", "wreck", "drift", "pearl", "shell",
                        "whale", "jelly", "trout", "fluke", "swell",
                        "current", "dolphin", "captain", "harpoon", "octopus",
                        "seaweed", "mariner", "vessel", "channel", "compass",
                        "stingray", "nautilus", "manatee", "flounder", "sailfish"
                )
        );
        levels = Map.of("level-1", level1);
    }

    public Optional<Level> findById(String id) {
        return Optional.ofNullable(levels.get(id));
    }
}
