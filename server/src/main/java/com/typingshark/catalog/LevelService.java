package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

/**
 * Business-logic facade over {@link LevelRepository}.
 */
@Service
public class LevelService {

    private final LevelRepository repository;

    public LevelService(LevelRepository repository) {
        this.repository = repository;
    }

    public Optional<Level> findById(String id) {
        return repository.findById(id);
    }

    public List<Level> findAll() {
        return repository.findAll();
    }
}
