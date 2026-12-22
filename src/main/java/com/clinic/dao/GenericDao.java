package com.clinic.dao;

import java.sql.SQLException;
import java.util.List;

/**
 * Generic DAO abstraction defining standard CRUD operations.
 */
public interface GenericDao<T> {
    T findById(int id) throws SQLException;

    List<T> findAll() throws SQLException;

    void insert(T entity) throws SQLException;

    void update(T entity) throws SQLException;

    void delete(int id) throws SQLException;
}
