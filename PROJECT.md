# OrgScan: Event Attendance Tracker

**Developer:** Rhysane Payla (BSIT-3D) · **Users:** officer, student, adviser  
**Final pull request deadline:** Friday, December 4

---

## Problem statement

LCC student organizations take attendance on paper sheets during assemblies of 300 to 500 students. Encoding takes
days, sheets get lost, and students sign for absent friends. Officers cannot easily compute fines or attendance rates
per member.

## General objective

To develop an attendance system where students check in by scanning a QR code tied to their account.

## Core modules (deliver all of them)

- Event creation with date, venue and time window
- Student QR code generation
- Officer scanner page (camera-based) that posts check-ins to the API
- Officer manual check-in by student number when a QR code cannot be scanned
- Attendance report per event and per student
- Automatic fine computation for absences

**Main CRUD resources (minimum):** Events, Attendance records, Fines  
**Key feature beyond CRUD:** QR and officer-assisted student-number check-ins are accepted only inside the event time window and only once per student; fines are computed for absences

## Who can do what

Officers create events and run the QR check-in. Students see only their own attendance and fines. The adviser views
every report but cannot edit attendance. A student can be checked in only once per event, and only during its time
window.

---

## Requirements for every IT304 system

| Area | Requirement |
| --- | --- |
| Stack | React (Vite) frontend + PHP API in `api/` + MySQL in `database.sql`, on the IT304 template |
| Login and roles | Login with hashed passwords; every PHP endpoint checks the user's role on the server |
| CRUD | Full create, read, update, delete on at least 3 resources |
| Key feature | The feature above works and is enforced in PHP, not only in React |
| Security | Prepared statements only (`?` placeholders), no passwords in the code |
| Data | `database.sql` creates all tables and sample data, and can be imported twice. Your live site is public: sample data only |
| Design | Works on a phone and a laptop |
| Workflow | Work on `dev`; every release goes through a pull request to `main` |

## How to build it: **P**roblems **R**equire **D**ata, **A**PIs, **F**rontends, **T**ests

| Step | Do this | By |
| --- | --- | --- |
| 1. Problem | List the pain points above and what your system must guarantee | Nov 11 |
| 2. Requirements | Write your roles, resources and rules (who can do what) in your README | Nov 11 |
| 3. Database | `database.sql`: one table per resource, foreign keys, sample data | Nov 18 |
| 4. API | `api/*.php`: login, roles, CRUD, the key feature | Nov 25 |
| 5. Frontend | React pages, one per task, phone-friendly | Nov 25 |
| 6. Test and deploy | Try to break each rule, build, push to `dev`, open a pull request | Dec 4 |

## How you'll be graded (100 points)

Graded on your **live site**, released from `main`, against this file. Full rubric: ask your instructor for the IT304 Final Project Rubric.

| Criterion | Points |
| --- | --- |
| Core modules: every module above works | 25 |
| Key feature: works and is enforced in PHP | 20 |
| Login and roles: hashed passwords, roles checked in PHP | 15 |
| Database: `database.sql` with tables, foreign keys, sample data | 10 |
| Security: prepared statements, no secrets in the code | 10 |
| Design: usable on a phone and a laptop | 10 |
| Workflow: steady commits, pull request by Dec 4 | 10 |

AI tools are allowed, but you must be able to explain any part of your code during the demo.
