package com.typingshark.catalog;

import com.typingshark.catalog.dto.Level;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
public class LevelService {

    private final LevelRepository repository;

    public LevelService(LevelRepository repository) {
        this.repository = repository;
    }

    public Optional<Level> findById(String id) {
        return repository.findById(id);
    }
}
