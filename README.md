# PRAROZ

## by kaos-codm(aka isaiahwebdev)
## sponsored by KAOS KONSEPT DIGITALS

## 🍽️ Recipe Hub

A simple and elegant recipe website where users can explore, submit, and manage delicious recipes. Designed with a clean frontend, JSON-based backend to feed frontend contents, MongoDB + Mongoose integration, and admin functionality for approving submissions.

---

## 🚀 Features

- 🧑‍🍳 Browse curated and user-submitted recipes  
- 📤 Submit your own recipes via an intuitive form  
- 🔍 Instant search bar with live filtering  
- 🔐 Admin panel for approving or rejecting submissions  
- 💬 Comment system linked to individual recipes  (not implemented yet)
- ☁️ Cloud image upload support (Cloudinary)  
- 📦 MongoDB data storage (recipes, submissions, comments)

---

## 📁 Project Structure

- **/functions/data**  
  Contains contents.json, comments.json that feeds frontend via corresponding API endpoints

- **/functions**
  Contains:
  Node.js backend with API endpoints
  Data folder that holds JSON-based files
  .env.example that handles API based keys
  A schema.sql that sets up database tables compatible with web structure

- **/public**  
  Frontend files (HTML, CSS, JS)
  Images folder that serves icon, logos etc

- **gitignore**  
  Ignores uneccessary documents upload

---

## 🧰 Tech Stack

- **Frontend:** HTML, CSS, JavaScript  
- **Backend:** Node.js (Express)  
- **Storage:** MongoDB storage 
- **Hosting:** Render  
- **Image Uploads:** Cloudinary (unsigned uploads)  
- **Mailing List Integration:** Mailchimp popup API  
- **Search System:** Reusable search component in pure JS

---

## 🛠️ Runtime / Database

- MongoDB is required for the application server.
- The server connects to MongoDB during startup and will **not** begin listening if the connection fails.
- JSON fallback storage is reserved for explicitly configured isolated test/development workflows (`FOODWAYS_ALLOW_JSON_FALLBACK=true`) and is not enabled by default.

## 🛠️ Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/KAOS-CODM/PRAROZ.git
cd PRAROZ

