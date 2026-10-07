package com.workshop.ledger.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        ProjectEntity::class,
        UserEntity::class,
        WageEntity::class,
        AttendanceEntity::class,
        ExpenseEntity::class,
        ReceiptEntity::class,
        PayoutEntity::class,
        TransferEntity::class,
        AdjustmentEntity::class,
        CategoryEntity::class
    ],
    version = 2,
    exportSchema = false
)
abstract class LedgerDatabase : RoomDatabase() {

    abstract fun ledgerDao(): LedgerDao

    companion object {
        const val DATABASE_NAME = "workshop-ledger.db"

        @Volatile
        private var instance: LedgerDatabase? = null

        /**
         * Hand-written migration 1 -> 2. The SQL mirrors exactly what Room generates for the
         * entities (column order, affinities, NOT NULL flags, primary keys and index names),
         * otherwise Room's schema validation would reject the migrated database.
         */
        val MIGRATION_1_2: Migration = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                MIGRATION_1_2_STATEMENTS.forEach { statement -> db.execSQL(statement) }
            }
        }

        private val MIGRATION_1_2_STATEMENTS = listOf(
            // ---- projects
            "CREATE TABLE IF NOT EXISTS `projects` (" +
                "`id` TEXT NOT NULL, `name` TEXT NOT NULL, `createdAt` INTEGER NOT NULL, " +
                "PRIMARY KEY(`id`))",

            // ---- users
            "CREATE TABLE IF NOT EXISTS `users` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `name` TEXT NOT NULL, " +
                "`role` TEXT NOT NULL, `type` TEXT NOT NULL, `workFactor` REAL NOT NULL, " +
                "`active` INTEGER NOT NULL, `main` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, " +
                "`deletedAt` INTEGER, PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_users_projectId` ON `users` (`projectId`)",

            // ---- wages
            "CREATE TABLE IF NOT EXISTS `wages` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `userId` TEXT NOT NULL, " +
                "`rate` REAL NOT NULL, `effectiveDate` TEXT NOT NULL, " +
                "PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_wages_projectId` ON `wages` (`projectId`)",
            "CREATE INDEX IF NOT EXISTS `index_wages_projectId_userId` ON `wages` (`projectId`, `userId`)",

            // ---- attendance
            "CREATE TABLE IF NOT EXISTS `attendance` (" +
                "`projectId` TEXT NOT NULL, `date` TEXT NOT NULL, `userId` TEXT NOT NULL, " +
                "`valueJson` TEXT NOT NULL, PRIMARY KEY(`projectId`, `date`, `userId`))",
            "CREATE INDEX IF NOT EXISTS `index_attendance_projectId` ON `attendance` (`projectId`)",
            "CREATE INDEX IF NOT EXISTS `index_attendance_projectId_date` ON `attendance` (`projectId`, `date`)",

            // ---- expenses
            "CREATE TABLE IF NOT EXISTS `expenses` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `date` TEXT NOT NULL, " +
                "`description` TEXT NOT NULL, `categoryId` TEXT, `payerId` TEXT, " +
                "`amount` REAL NOT NULL, `active` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, " +
                "`updatedAt` INTEGER NOT NULL, PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_expenses_projectId_date` ON `expenses` (`projectId`, `date`)",

            // ---- receipts
            "CREATE TABLE IF NOT EXISTS `receipts` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `dateFrom` TEXT NOT NULL, " +
                "`dateTo` TEXT NOT NULL, `amount` REAL NOT NULL, `description` TEXT NOT NULL, " +
                "`active` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, " +
                "PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_receipts_projectId_dateFrom` ON `receipts` (`projectId`, `dateFrom`)",

            // ---- payouts
            "CREATE TABLE IF NOT EXISTS `payouts` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `date` TEXT NOT NULL, " +
                "`userId` TEXT NOT NULL, `amount` REAL NOT NULL, `description` TEXT NOT NULL, " +
                "`active` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, `updatedAt` INTEGER NOT NULL, " +
                "PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_payouts_projectId_date` ON `payouts` (`projectId`, `date`)",

            // ---- transfers
            "CREATE TABLE IF NOT EXISTS `transfers` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `date` TEXT NOT NULL, " +
                "`fromId` TEXT, `toId` TEXT, `amount` REAL NOT NULL, `description` TEXT NOT NULL, " +
                "`kind` TEXT NOT NULL, `active` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, " +
                "`updatedAt` INTEGER NOT NULL, PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_transfers_projectId_date` ON `transfers` (`projectId`, `date`)",

            // ---- adjustments
            "CREATE TABLE IF NOT EXISTS `adjustments` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `date` TEXT NOT NULL, " +
                "`userId` TEXT NOT NULL, `kind` TEXT NOT NULL, `amount` REAL NOT NULL, " +
                "`description` TEXT NOT NULL, `active` INTEGER NOT NULL, `createdAt` INTEGER NOT NULL, " +
                "`updatedAt` INTEGER NOT NULL, PRIMARY KEY(`projectId`, `id`))",
            "CREATE INDEX IF NOT EXISTS `index_adjustments_projectId_date` ON `adjustments` (`projectId`, `date`)",

            // ---- categories
            "CREATE TABLE IF NOT EXISTS `categories` (" +
                "`projectId` TEXT NOT NULL, `id` TEXT NOT NULL, `name` TEXT NOT NULL, " +
                "PRIMARY KEY(`projectId`, `id`))"
        )

        /** Factory method: builds the database file "workshop-ledger.db" with all migrations. */
        fun create(context: Context): LedgerDatabase =
            Room.databaseBuilder(
                context.applicationContext,
                LedgerDatabase::class.java,
                DATABASE_NAME
            )
                .addMigrations(MIGRATION_1_2)
                .build()

        /** Process-wide singleton built on top of [create]. */
        fun getInstance(context: Context): LedgerDatabase =
            instance ?: synchronized(this) {
                instance ?: create(context).also { instance = it }
            }
    }
}
