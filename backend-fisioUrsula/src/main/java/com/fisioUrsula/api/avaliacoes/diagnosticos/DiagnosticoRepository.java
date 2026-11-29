package com.fisioUrsula.api.avaliacoes.diagnosticos;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface DiagnosticoRepository extends JpaRepository<Diagnostico,Long> {

    Optional<Diagnostico> findByNomeIgnoreCase(String nome);

    List<Diagnostico> findByNomeContainingIgnoreCase(String nome);

    boolean existsByNomeIgnoreCaseAndIdNot(String nome, Long id);

}
