# Workshop Ledger (استیار)

A **zero-internet**, offline-first financial management system designed for workshops and small businesses. Built with a native Android WebView host and a pure HTML/CSS/JavaScript frontend.

## Features

- **Multi-Project Support**: Manage multiple independent ledgers
- **Attendance Tracking**: Record work hours with different statuses (full day, half day, hourly, absent)
- **Financial Engine**: Automatic profit calculation and fair distribution using largest-remainder method
- **Expense Management**: Track shared and personal expenses with categories
- **Receipt & Payout Tracking**: Complete cash flow management
- **Jalali (Persian) Calendar**: Full support for Persian calendar system
- **Offline-First**: Works completely without internet connection
- **Data Export/Import**: Backup and restore your data via JSON files
- **Theming**: Light/dark mode with system preference detection

## Project Structure

```
ledger-app/
├── android/                    # Native Android application
│   ├── app/
│   │   ├── src/main/java/    # Kotlin source code
│   │   │   └── com/workshop/ledger/
│   │   │       ├── MainActivity.kt     # WebView host activity
│   │   │       ├── data/               # Room database & repositories
│   │   │       │   ├── Entities.kt     # Room entity definitions
│   │   │       │   ├── LedgerDatabase.kt
│   │   │       │   ├── LedgerDao.kt
│   │   │       │   ├── LedgerRepository.kt
│   │   │       │   ├── LedgerPreferences.kt
│   │   │       │   └── StateValidator.kt
│   │   │       └── web/                # WebView integration
│   │   │           ├── NativeBridge.kt  # JS ↔ Native bridge
│   │   │           └── LedgerWebViewClient.kt
│   │   └── src/main/assets/    # Static web assets (built from web-src/)
│   │       └── index.html
│   └── build.gradle.kts        # Android build configuration
│
├── web-src/                    # Frontend source (concatenated into index.html)
│   ├── 00-head.html            # HTML head section
│   ├── 01-body.html            # HTML body structure
│   ├── 10-jalali.js            # Jalali calendar engine
│   ├── 20-engine.js            # Financial calculation engine
│   ├── 30-core.js              # Core state management
│   ├── 40-datepicker.js        # Date picker component
│   ├── 50-attendance.js        # Attendance management
│   ├── 60-shell.js             # UI shell & navigation
│   ├── 70-crud.js              # CRUD operations
│   ├── 80-dashboard.js         # Dashboard & KPIs
│   ├── 85-reports.js           # Reporting features
│   ├── 90-project.js           # Project management
│   └── 99-tail.html            # HTML closing tags
│
├── src/                       # React/Vite frontend (alternative)
│   ├── App.tsx
│   ├── main.tsx
│   └── utils/cn.ts
│
├── scripts/
│   └── build-web.sh           # Build script for web assets
│
├── .github/workflows/
│   └── build.yml              # GitHub Actions CI/CD
│
└── package.json              # Node.js dependencies for build tools
```

## Quick Start

### Android Development

1. **Prerequisites**:
   - Android Studio (latest stable)
   - JDK 17+
   - Android SDK 35

2. **Open the project**:
   ```bash
   # Open android/ directory in Android Studio
   # Or from command line:
   cd android
   ./gradlew assembleDebug
   ```

3. **Run on device**:
   ```bash
   ./gradlew installDebug
   ```

### Web Development

The web frontend is built from `web-src/` files and embedded in the Android app.

1. **Build web assets**:
   ```bash
   chmod +x scripts/build-web.sh
   ./scripts/build-web.sh
   ```

2. **Test in browser**:
   Open `index.html` in a browser to test the web components.

### React Development (Alternative Frontend)

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Run development server**:
   ```bash
   npm run dev
   ```

3. **Build for production**:
   ```bash
   npm run build
   ```

## Architecture

### Android Layer
- **Single Activity Architecture**: `MainActivity` hosts a hardened WebView
- **Room Database**: Persistent storage for all ledger data
- **DataStore Preferences**: For user settings and preferences
- **Native Bridge**: JavaScript ↔ Kotlin communication via `NativeBridge`
- **Security**: WebView configured with strict security settings (no external URLs, no file access)

### Web Layer
- **Zero Dependencies**: Pure HTML/CSS/JavaScript (no npm packages)
- **Modular Design**: Features split across numbered JS files for controlled loading order
- **Jalali Calendar**: Complete Persian calendar implementation with date math
- **Financial Engine**: Integer-based calculation to avoid floating-point errors
- **Responsive UI**: Works on mobile and desktop with RTL support

### Data Model

**Core Entities:**
- **Projects**: Isolated ledger instances
- **Users**: Workers with roles (master, apprentice, custom)
- **Wages**: Rate history per user
- **Attendance**: Daily work records
- **Expenses**: Cost tracking with categories
- **Receipts**: Income records
- **Payouts**: Cash payments to staff
- **Transfers**: Money movement between users
- **Adjustments**: Bonuses, penalties, assistance, settlements

## Build & Release

### Debug Build
```bash
cd android
./gradlew assembleDebug
```

### Release Build

1. **Configure signing** (optional):
   ```bash
   # Copy and edit keystore.properties.example
   cp keystore.properties.example keystore.properties
   # Edit keystore.properties with your signing keys
   ```

2. **Build release APK**:
   ```bash
   ./gradlew assembleRelease
   ```

3. **Build release bundle**:
   ```bash
   ./gradlew bundleRelease
   ```

### CI/CD

The GitHub Actions workflow automatically:
1. Extracts the project from the zip archive
2. Builds the Android APK
3. Uploads the artifact

## Data Management

### Backup
All data is stored in the Android app's internal storage. Use the in-app export feature to create JSON backups.

### Import/Export
- **Full Database**: Export/import complete state including all projects
- **Single Project**: Export/import individual project data
- **Format**: JSON with UTF-8 encoding

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is proprietary software. All rights reserved.

## Contact

For questions or support, please refer to the project documentation or open an issue in the repository.

---

**Note**: This application is designed primarily for Persian-speaking users and uses the Jalali calendar system. All date handling, formatting, and user interface elements respect RTL (right-to-left) direction.
