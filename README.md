<div align="center">

# Web-Monev

### Research Monitoring & Evaluation Platform

A web-based platform for managing research activities, monitoring implementation progress, and tracking research outputs in a centralized workspace.

[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Supabase](https://img.shields.io/badge/Backend-Supabase-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

**[Live Application](https://web-monev.vercel.app/) · [Source Code](https://github.com/MForce7/Web-Monev)**

</div>

---

## Overview

**Web-Monev** is a web application designed to support the monitoring and evaluation (*monitoring dan evaluasi / monev*) of research activities. It provides a centralized environment for organizing researcher information, research activity records, implementation progress, and research outputs.

The application is intended to help administrators and research teams manage monitoring data more consistently, reduce repetitive administrative work, and make research progress easier to review.

Rather than relying on disconnected spreadsheets and manual recapitulation, Web-Monev brings key monitoring workflows into one application.

## Key Features

> The feature list below describes the application's intended workflows. Availability may depend on the current deployment and user role.

### Research Activity Management
- Manage researcher profiles and research activity records.
- Record activity information, including title, implementation year, funding category, responsible unit, and implementation status.
- Organize research activities by research group, organizational unit, and funding scheme.
- Maintain structured activity data for monitoring and reporting.

### Monitoring & Progress Tracking
- Record periodic implementation progress through activity logbooks.
- Track monthly progress and follow-up activities.
- Monitor research outputs and their development over the implementation period.
- Review activity status and progress information in a structured format.

### Research Output Management
- Organize research outputs and targets, including:
  - Prototypes (*Purwarupa*)
  - Publications
  - Patents
  - Copyrights (*Hak Cipta*)
  - Models
  - Recommendations and policy brief manuscripts
  - Other intellectual property and research outputs
- Record progress and supporting information for each output.

### Researcher Administration
- Provide administrator-managed researcher account creation.
- Manage researcher profile information and organizational assignments.
- Support NIP-based researcher identification and duplicate checking.
- Separate administrative account management from researcher-facing workflows.

### Excel Import & Data Processing
- Import researcher and activity data from Excel workbooks.
- Validate required fields before processing imported records.
- Support batch-oriented account and activity data entry.
- Reduce manual data entry for larger datasets.

### Reporting & Document Export
- Prepare structured monitoring information for review.
- Support document and tabular export workflows where implemented in the application.

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 19 | User interface |
| Language | TypeScript 6 | Type-safe application development |
| Build tool | Vite 8 | Development server and production build |
| Routing | React Router 7 | Client-side navigation |
| Backend / Database | Supabase | Authentication, PostgreSQL database, and backend services |
| Styling | Tailwind CSS 4 | Utility-first styling |
| Spreadsheet processing | ExcelJS, SheetJS (`xlsx`) | Excel import and processing |
| PDF generation | jsPDF, jsPDF-AutoTable | PDF document generation |
| Media management | Cloudinary | Image and media handling |
| Additional integration | Google Apps Script | Supporting integration workflows, where configured |
| Code quality | ESLint | Static analysis and linting |

## System Architecture

Web-Monev uses a frontend application connected to Supabase services. The frontend handles user interaction and application workflows, while Supabase provides backend capabilities such as authentication and database access.

```mermaid
flowchart TD
    U["Administrator / Researcher"] --> FE["React + TypeScript Frontend"]
    FE --> AUTH["Supabase Authentication"]
    FE --> DB["Supabase PostgreSQL Database"]
    FE --> FILE["File & Spreadsheet Processing"]
    FE -.-> MEDIA["Cloudinary Media Service"]
    FE -.-> GAS["Google Apps Script Integration"]
    DB --> DATA["Researcher, Activity & Monitoring Data"]
```

**Architecture notes**
- The React application communicates with Supabase through the Supabase JavaScript client.
- Authentication and authorization should be enforced through Supabase policies and backend-side checks, not only frontend route visibility.
- Spreadsheet parsing and validation are handled by frontend libraries where appropriate.
- Optional external integrations are only available when their corresponding services and configuration are deployed.

## Project Structure

The repository is organized around the frontend application and its supporting integrations.

```text
Web-Monev/
├── apps-script/          # Google Apps Script integration files
├── excel_import_exmpl/   # Excel import examples and templates
├── public/               # Static assets
├── src/                  # React and TypeScript application source
├── supabase/              # Supabase-related configuration and resources
├── .vscode/               # Editor workspace settings
├── eslint.config.js       # ESLint configuration
├── index.html             # HTML entry point
├── netlify.toml           # Netlify deployment configuration
├── package.json           # Dependencies and npm scripts
├── package-lock.json      # Dependency lockfile
├── tsconfig.json          # TypeScript configuration
├── vite.config.ts         # Vite configuration
└── LICENSE                # GPL-3.0 license
```

## Getting Started

### Prerequisites

Make sure the following tools and services are available:

- [Node.js](https://nodejs.org/) — use a version compatible with the installed Vite release.
- npm — included with Node.js.
- A [Supabase](https://supabase.com/) project.
- Access to the required Cloudinary or Google Apps Script services if those integrations are enabled.

### 1. Clone the Repository

```bash
git clone https://github.com/MForce7/Web-Monev.git
cd Web-Monev
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root.

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_or_publishable_key
```

Replace the placeholder values with the project URL and public client key from your Supabase project settings.

If the application uses additional environment variables for Cloudinary, Google Apps Script, or other integrations, configure them according to the corresponding implementation and deployment environment. Do not place service-role keys, database passwords, private API secrets, or other privileged credentials in variables prefixed with `VITE_`: Vite exposes these values to the browser bundle.

### 4. Configure Supabase

Before running the application, prepare the Supabase project used by the deployment.

At minimum:

1. Configure the database schema required by the application.
2. Configure Supabase Authentication.
3. Set up the required Row Level Security (RLS) policies.
4. Configure any required database functions, triggers, and Edge Functions.
5. Configure Storage buckets and access policies if file storage is used.
6. Verify that the frontend environment variables point to the intended Supabase project.

The repository contains a `supabase/` directory for Supabase-related resources. Review its contents and the application's data-access code before applying database changes to an existing project.

**Important:** A frontend `.env` file does not create database tables, policies, users, or Edge Functions. Those resources must be configured separately in Supabase.

### 5. Run the Development Server

```bash
npm run dev
```

Vite will print the local development URL in the terminal, typically:

```text
http://localhost:5173
```

To expose the development server to other devices on the local network:

```bash
npm run dev:network
```

### 6. Build for Production

```bash
npm run build
```

The production output is generated in the `dist/` directory.

To preview the production build locally:

```bash
npm run preview
```

### 7. Run Linting

```bash
npm run lint
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the local Vite development server |
| `npm run dev:network` | Start Vite and expose it on the local network |
| `npm run build` | Run TypeScript project build checks and create the production bundle |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint across the project |

## Data & Security Considerations

Because Web-Monev handles researcher identities and institutional research records, deployment should follow appropriate security practices.

- **Use Row Level Security (RLS).** Enable and configure RLS for tables exposed through the Supabase API.
- **Apply least-privilege access.** Give each user role only the permissions required for its responsibilities.
- **Protect privileged credentials.** Never expose Supabase service-role keys, private API keys, or database credentials in frontend code or public repositories.
- **Validate on trusted boundaries.** Do not rely exclusively on client-side validation for account creation, imports, or sensitive updates. Enforce critical validation in trusted backend functions.
- **Protect account administration.** Restrict account creation and role changes to authorized administrators.
- **Validate imported workbooks.** Check required fields, data types, duplicate identifiers, and relationships before inserting records.
- **Review storage access.** Configure bucket policies and external media permissions deliberately.
- **Use environment-specific configuration.** Keep development and production credentials separate.
- **Back up important data.** Establish a database backup and recovery process appropriate to the operational requirements.

## Deployment

The repository includes deployment configuration files for hosting environments. The production application is linked from the repository's About section:

**Live application:** [https://web-monev.vercel.app/](https://web-monev.vercel.app/)

For a typical Vite deployment:

1. Connect the repository to the selected hosting provider.
2. Set the build command to `npm run build`.
3. Set the output directory to `dist`.
4. Add the required environment variables in the hosting provider's project settings.
5. Configure SPA fallback/rewrite behavior so client-side routes resolve to `index.html`.
6. Deploy and verify authentication, database access, imports, and other integrations in the production environment.

The repository also contains `netlify.toml`; review the active hosting configuration before changing deployment settings. Hosting-specific environment variables and redirect rules must be configured in the provider actually used for production.

## Development Guidelines

When extending the application:

1. Keep TypeScript types aligned with the Supabase database schema.
2. Validate user input before submitting database mutations.
3. Keep authorization decisions on trusted backend boundaries.
4. Handle loading, empty, success, and error states in user-facing workflows.
5. Test Excel imports with valid, incomplete, duplicated, and malformed workbooks.
6. Avoid committing `.env` files, credentials, generated build output, or private institutional data.
7. Run the production build and lint checks before submitting changes.

## Troubleshooting

| Problem | Things to check |
|---|---|
| Supabase connection fails | Verify the project URL, public key, network access, and environment variable names |
| Data is not visible | Check authentication state, RLS policies, user role, and query filters |
| Database insert is rejected | Check required columns, constraints, data types, and foreign-key relationships |
| Excel import fails | Check workbook format, column names, required fields, duplicate identifiers, and validation output |
| A client-side route returns 404 after deployment | Configure the hosting provider's SPA rewrite/fallback rule |
| Production build fails | Run `npm run build` locally and inspect TypeScript and Vite errors |
| Lint reports errors | Run `npm run lint` and review the reported source locations |

## Contributing

Contributions, bug reports, and improvement suggestions are welcome.

1. Fork the repository.
2. Create a feature branch:

   ```bash
   git checkout -b feature/your-feature-name
   ```

3. Make your changes and verify them locally.
4. Run the available checks:

   ```bash
   npm run lint
   npm run build
   ```

5. Commit your changes with a clear message.
6. Open a Pull Request describing the changes and any relevant testing.

For significant changes to database structure, authentication, or import workflows, include the required migration or backend configuration notes in the Pull Request.

## License

This project is distributed under the **GNU General Public License v3.0 (GPL-3.0)**. See the [`LICENSE`](LICENSE) file for the complete license text.

## Acknowledgements

Web-Monev is built with the open-source ecosystem around React, TypeScript, Vite, Supabase, and the other libraries listed in the technology stack.

---

<div align="center">

**Web-Monev** · Research Monitoring & Evaluation Platform

[Live Application](https://web-monev.vercel.app/) · [GitHub Repository](https://github.com/MForce7/Web-Monev)

</div>
