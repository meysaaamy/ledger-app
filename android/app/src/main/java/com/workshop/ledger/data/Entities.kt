package com.workshop.ledger.data

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * All child tables are scoped by [projectId] (composite primary keys) so that every
 * project is a fully isolated ledger inside one database file.
 */

@Entity(tableName = "projects")
data class ProjectEntity(
    @PrimaryKey val id: String,
    val name: String,
    val createdAt: Long
)

@Entity(
    tableName = "users",
    primaryKeys = ["projectId", "id"],
    indices = [Index(value = ["projectId"])]
)
data class UserEntity(
    val projectId: String,
    val id: String,
    val name: String,
    val role: String,
    /** 'master' | 'apprentice' | 'custom' */
    val type: String,
    val workFactor: Double,
    val active: Boolean,
    val main: Boolean,
    val createdAt: Long,
    val deletedAt: Long? = null
)

@Entity(
    tableName = "wages",
    primaryKeys = ["projectId", "id"],
    indices = [
        Index(value = ["projectId"]),
        Index(value = ["projectId", "userId"])
    ]
)
data class WageEntity(
    val projectId: String,
    val id: String,
    val userId: String,
    val rate: Double,
    /** Jalali date, YYYY/MM/DD */
    val effectiveDate: String
)

@Entity(
    tableName = "attendance",
    primaryKeys = ["projectId", "date", "userId"],
    indices = [
        Index(value = ["projectId"]),
        Index(value = ["projectId", "date"])
    ]
)
data class AttendanceEntity(
    val projectId: String,
    val date: String,
    val userId: String,
    /** JSON literal: 1, 0.5, 0 or {"t":"h","h":N} */
    val valueJson: String
)

@Entity(
    tableName = "expenses",
    primaryKeys = ["projectId", "id"],
    indices = [Index(value = ["projectId", "date"])]
)
data class ExpenseEntity(
    val projectId: String,
    val id: String,
    val date: String,
    val description: String,
    val categoryId: String? = null,
    /** 'shared' (workshop fund) or a master's user id */
    val payerId: String? = null,
    val amount: Double,
    val active: Boolean,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(
    tableName = "receipts",
    primaryKeys = ["projectId", "id"],
    indices = [Index(value = ["projectId", "dateFrom"])]
)
data class ReceiptEntity(
    val projectId: String,
    val id: String,
    val dateFrom: String,
    val dateTo: String,
    val amount: Double,
    val description: String,
    val active: Boolean,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(
    tableName = "payouts",
    primaryKeys = ["projectId", "id"],
    indices = [Index(value = ["projectId", "date"])]
)
data class PayoutEntity(
    val projectId: String,
    val id: String,
    val date: String,
    val userId: String,
    val amount: Double,
    val description: String,
    val active: Boolean,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(
    tableName = "transfers",
    primaryKeys = ["projectId", "id"],
    indices = [Index(value = ["projectId", "date"])]
)
data class TransferEntity(
    val projectId: String,
    val id: String,
    val date: String,
    val fromId: String? = null,
    val toId: String? = null,
    val amount: Double,
    val description: String,
    /** 'peer' | 'advance' */
    val kind: String,
    val active: Boolean,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(
    tableName = "adjustments",
    primaryKeys = ["projectId", "id"],
    indices = [Index(value = ["projectId", "date"])]
)
data class AdjustmentEntity(
    val projectId: String,
    val id: String,
    val date: String,
    val userId: String,
    /** 'bonus' | 'penalty' | 'assistance' | 'settle' */
    val kind: String,
    val amount: Double,
    val description: String,
    val active: Boolean,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(
    tableName = "categories",
    primaryKeys = ["projectId", "id"]
)
data class CategoryEntity(
    val projectId: String,
    val id: String,
    val name: String
)
