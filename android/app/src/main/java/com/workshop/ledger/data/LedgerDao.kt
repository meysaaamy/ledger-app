package com.workshop.ledger.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction

@Dao
interface LedgerDao {

    // ------------------------------------------------------------------ reads (all projects)
    @Query("SELECT * FROM projects ORDER BY createdAt ASC, id ASC")
    suspend fun getProjects(): List<ProjectEntity>

    @Query("SELECT * FROM users ORDER BY projectId ASC, createdAt ASC, id ASC")
    suspend fun getAllUsers(): List<UserEntity>

    @Query("SELECT * FROM wages ORDER BY projectId ASC, effectiveDate ASC, id ASC")
    suspend fun getAllWages(): List<WageEntity>

    @Query("SELECT * FROM attendance ORDER BY projectId ASC, date ASC, userId ASC")
    suspend fun getAllAttendance(): List<AttendanceEntity>

    @Query("SELECT * FROM expenses ORDER BY projectId ASC, date ASC, createdAt ASC, id ASC")
    suspend fun getAllExpenses(): List<ExpenseEntity>

    @Query("SELECT * FROM receipts ORDER BY projectId ASC, dateFrom ASC, createdAt ASC, id ASC")
    suspend fun getAllReceipts(): List<ReceiptEntity>

    @Query("SELECT * FROM payouts ORDER BY projectId ASC, date ASC, createdAt ASC, id ASC")
    suspend fun getAllPayouts(): List<PayoutEntity>

    @Query("SELECT * FROM transfers ORDER BY projectId ASC, date ASC, createdAt ASC, id ASC")
    suspend fun getAllTransfers(): List<TransferEntity>

    @Query("SELECT * FROM adjustments ORDER BY projectId ASC, date ASC, createdAt ASC, id ASC")
    suspend fun getAllAdjustments(): List<AdjustmentEntity>

    @Query("SELECT * FROM categories ORDER BY projectId ASC, rowid ASC")
    suspend fun getAllCategories(): List<CategoryEntity>

    // ------------------------------------------------------------------ reads (one project)
    @Query("SELECT * FROM users WHERE projectId = :projectId ORDER BY createdAt ASC, id ASC")
    suspend fun getUsers(projectId: String): List<UserEntity>

    @Query("SELECT * FROM wages WHERE projectId = :projectId ORDER BY effectiveDate ASC, id ASC")
    suspend fun getWages(projectId: String): List<WageEntity>

    @Query("SELECT * FROM attendance WHERE projectId = :projectId ORDER BY date ASC, userId ASC")
    suspend fun getAttendance(projectId: String): List<AttendanceEntity>

    @Query("SELECT * FROM expenses WHERE projectId = :projectId ORDER BY date ASC, createdAt ASC, id ASC")
    suspend fun getExpenses(projectId: String): List<ExpenseEntity>

    @Query("SELECT * FROM receipts WHERE projectId = :projectId ORDER BY dateFrom ASC, createdAt ASC, id ASC")
    suspend fun getReceipts(projectId: String): List<ReceiptEntity>

    @Query("SELECT * FROM payouts WHERE projectId = :projectId ORDER BY date ASC, createdAt ASC, id ASC")
    suspend fun getPayouts(projectId: String): List<PayoutEntity>

    @Query("SELECT * FROM transfers WHERE projectId = :projectId ORDER BY date ASC, createdAt ASC, id ASC")
    suspend fun getTransfers(projectId: String): List<TransferEntity>

    @Query("SELECT * FROM adjustments WHERE projectId = :projectId ORDER BY date ASC, createdAt ASC, id ASC")
    suspend fun getAdjustments(projectId: String): List<AdjustmentEntity>

    @Query("SELECT * FROM categories WHERE projectId = :projectId ORDER BY rowid ASC")
    suspend fun getCategories(projectId: String): List<CategoryEntity>

    // ------------------------------------------------------------------ bulk inserts
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProjects(items: List<ProjectEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertUsers(items: List<UserEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertWages(items: List<WageEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAttendance(items: List<AttendanceEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertExpenses(items: List<ExpenseEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertReceipts(items: List<ReceiptEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPayouts(items: List<PayoutEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTransfers(items: List<TransferEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAdjustments(items: List<AdjustmentEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCategories(items: List<CategoryEntity>)

    // ------------------------------------------------------------------ scoped deletes
    @Query("DELETE FROM users WHERE projectId = :projectId")
    suspend fun deleteUsers(projectId: String)

    @Query("DELETE FROM wages WHERE projectId = :projectId")
    suspend fun deleteWages(projectId: String)

    @Query("DELETE FROM attendance WHERE projectId = :projectId")
    suspend fun deleteAttendance(projectId: String)

    @Query("DELETE FROM expenses WHERE projectId = :projectId")
    suspend fun deleteExpenses(projectId: String)

    @Query("DELETE FROM receipts WHERE projectId = :projectId")
    suspend fun deleteReceipts(projectId: String)

    @Query("DELETE FROM payouts WHERE projectId = :projectId")
    suspend fun deletePayouts(projectId: String)

    @Query("DELETE FROM transfers WHERE projectId = :projectId")
    suspend fun deleteTransfers(projectId: String)

    @Query("DELETE FROM adjustments WHERE projectId = :projectId")
    suspend fun deleteAdjustments(projectId: String)

    @Query("DELETE FROM categories WHERE projectId = :projectId")
    suspend fun deleteCategories(projectId: String)

    // ------------------------------------------------------------------ orphan clean-up
    @Query("DELETE FROM projects WHERE id NOT IN (:retainedIds)")
    suspend fun deleteProjectsNotIn(retainedIds: List<String>)

    @Query("DELETE FROM users WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteUsersNotIn(retainedIds: List<String>)

    @Query("DELETE FROM wages WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteWagesNotIn(retainedIds: List<String>)

    @Query("DELETE FROM attendance WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteAttendanceNotIn(retainedIds: List<String>)

    @Query("DELETE FROM expenses WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteExpensesNotIn(retainedIds: List<String>)

    @Query("DELETE FROM receipts WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteReceiptsNotIn(retainedIds: List<String>)

    @Query("DELETE FROM payouts WHERE projectId NOT IN (:retainedIds)")
    suspend fun deletePayoutsNotIn(retainedIds: List<String>)

    @Query("DELETE FROM transfers WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteTransfersNotIn(retainedIds: List<String>)

    @Query("DELETE FROM adjustments WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteAdjustmentsNotIn(retainedIds: List<String>)

    @Query("DELETE FROM categories WHERE projectId NOT IN (:retainedIds)")
    suspend fun deleteCategoriesNotIn(retainedIds: List<String>)

    // ------------------------------------------------------------------ atomic replace
    /**
     * Replaces every record that belongs to [projectId] inside ONE database transaction:
     * old rows of that project only are deleted first, then the new rows are inserted.
     * Other projects are never touched.
     */
    @Transaction
    suspend fun replaceScopedProjectData(
        projectId: String,
        users: List<UserEntity>,
        wages: List<WageEntity>,
        attendance: List<AttendanceEntity>,
        expenses: List<ExpenseEntity>,
        receipts: List<ReceiptEntity>,
        payouts: List<PayoutEntity>,
        transfers: List<TransferEntity>,
        adjustments: List<AdjustmentEntity>,
        categories: List<CategoryEntity>
    ) {
        deleteUsers(projectId)
        deleteWages(projectId)
        deleteAttendance(projectId)
        deleteExpenses(projectId)
        deleteReceipts(projectId)
        deletePayouts(projectId)
        deleteTransfers(projectId)
        deleteAdjustments(projectId)
        deleteCategories(projectId)

        if (users.isNotEmpty()) insertUsers(users)
        if (wages.isNotEmpty()) insertWages(wages)
        if (attendance.isNotEmpty()) insertAttendance(attendance)
        if (expenses.isNotEmpty()) insertExpenses(expenses)
        if (receipts.isNotEmpty()) insertReceipts(receipts)
        if (payouts.isNotEmpty()) insertPayouts(payouts)
        if (transfers.isNotEmpty()) insertTransfers(transfers)
        if (adjustments.isNotEmpty()) insertAdjustments(adjustments)
        if (categories.isNotEmpty()) insertCategories(categories)
    }
}
