# Facebook Reel: Network Content Filter (v0.2.13)

## Mission Statement
*Code is the architecture of our digital experience; let us build it with intentionality and respect for the human mind.*

This project aims to fight doomscrolling and algorithmic manipulation by giving users the tools to curate their own content streams. It is a powerful, privacy-focused Userscript designed to help users regain control over their digital experience by filtering Facebook Reels at the network and DOM levels.

## The "I Just Want It To Work" Guide (Simplified)

### 1. How to use this if you aren't a "Computer Person"
*   **Install the tool:** Follow the steps in the **Installation** section below.
*   **Go to Facebook Reels:** You will see a green control panel in the corner.
*   **Hate the person on screen?** Click `Block Current`. You will never see them again.
*   **Hate the *type* of video?** (e.g., Pranks, Politics, Clickbait):
    1. Click the `☰` (Hamburger icon) to open **Options**.
    2. Click `+ New Genre` and name it something like `Junk`.
    3. Now, whenever you see a video of that type, click the button that says `+ Junk` on your panel.
    4. Finally, click the `BLOCK` button next to the word `Junk`. 
*   **That's it.** The script now knows that "Junk" is forbidden and will kill those videos for you.

### 2. What is this actually doing?
Facebook is like a waiter who keeps bringing you a dish you hate. Even when you tell them "I don't want to see this," they often ignore you. 

This script acts like a personal assistant. It tries to read labels in the kitchen (**Network Filter**) to stop the dish before it leaves. If it misses it, it tries to snatch the plate out of the waiter's hand as he walks to your table (**DOM Filter**). Because Facebook is extremely fast, you might still see a brief "flicker" of a thumbnail or a "clunky" skip transition as the script forces the browser to move to the next item.

### 3. What is "Metadata" and why should I care?
"Metadata" is just a fancy word for **Labels**. When you click a Genre button, you are labeling a creator. You are teaching the script: *"This person belongs to the 'Annoying' category."* 

By creating these labels, you are building a custom filter that is much smarter than Facebook's. You are creating your own "Database" of what is worth your time and what isn't.

### 4. Why not just use Facebook's "Show Less" button?
Because Facebook's button is a suggestion, not a command. Their algorithm is designed to keep you scrolling for as long as possible to show you more ads. If the algorithm thinks a "Rage Bait" video will keep you on the site, it will ignore your preferences. 

**This script does not ask for permission.** It intercepts the data and deletes the parts you don't like. It's a way to force the "Show Less" logic to actually work.

---

## Core Features

### 1. Multi-Layer Filtering
*   **GraphQL Interception:** Intercepts `fetch` and `XHR` requests to remove blocked content from the data stream before it renders.
*   **Keyword & Creator Blocking:** Block content based on specific creator names or keywords found in descriptions and overlay text.
*   **Genre Categorization:** Group creators into custom "Genres" (e.g., Tech, Comedy, News). You can block or allow entire categories with a single click.
*   **Aggressive Skipping:** Combined network nullification and DOM-level enforcement to minimize exposure to unwanted content.

### 2. Advanced HUD (Heads-Up Display)
*   **Real-time Analytics:** Track `REQS` (Network health), `SEEN` (Unique reels encountered), and `BLKD` (Total filtered content).
*   **Activity Log:** A scrolling console showing exactly why a reel was skipped (e.g., "NET:Genre" or "DOM:Keyword").
*   **Genre Manager:** Right-click genre tags to rename, delete, or manage the list of creators assigned to that category.
*   **Minimized Mode:** Collapse the HUD into a tiny diagnostic strip to save screen real estate.

### 3. Data Integrity & Portability
*   **Secure Persistence:** Uses `GM_storage` to ensure your blocklists and settings survive browser cache clears and script updates.
*   **Export/Import:** Easily move your configuration between devices using JSON files via the Options menu.

---

## Installation Instructions

### Prerequisites
You need a browser extension that supports Userscripts. Highly recommended options include:
*   **Tampermonkey** (Chrome, Edge, Safari, Firefox)
*   **Violentmonkey** (Open Source alternative)

### Steps to Install

1.  **Install the Extension:** Install Tampermonkey or your preferred manager from your browser's web store.
2.  **Create a New Script:**
    *   Click the Tampermonkey icon in your browser toolbar.
    *   Select **Create a new script**.
3.  **Copy the Code:**
    *   Open `Facebook Reel- Network Content Filter.user.js` from this repository.
    *   Copy the entire contents of the file.
4.  **Paste and Save:**
    *   Delete any default code in the Tampermonkey editor.
    *   Paste the copied script.
    *   Go to **File > Save** (or press `Ctrl+S`).
5.  **Navigate to Facebook:**
    *   Go to `facebook.com/reels`. 
    *   The Green HUD should appear in the bottom-left corner of your screen.

---

## How to Use

*   **Blocking:** Click **Block Current** to add the visible creator to your global blocklist.
*   **Tagging:** Click a **Genre Button** (e.g., "+ Tech") to assign the current creator to that genre.
*   **Managing:** Right-click any Genre button to open the **Context Menu** for renaming or deleting the genre.
*   **Options:** Click the **☰ (Hamburger)** icon to open the Options window. Here you can add new genres, keywords, or toggle the visibility of diagnostic fields.
*   **Stats Reset:** Right-click the **Stats Area** (REQS/SEEN/BLKD) to reset your persistent counters to zero.
