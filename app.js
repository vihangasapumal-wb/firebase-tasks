import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  onValue,
  remove
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBY3dbiFkUH7HjVoqvovjKXhrU4GYqM5VA",
  authDomain: "task-manager-5ae0e.firebaseapp.com",
  databaseURL: "https://task-manager-5ae0e-default-rtdb.firebaseio.com",
  projectId: "task-manager-5ae0e",
  storageBucket: "task-manager-5ae0e.firebasestorage.app",
  messagingSenderId: "1056475343660",
  appId: "1:1056475343660:web:d6ffaecb78567bd47a5a89"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const tasksRef = ref(db, "tasks");

const taskForm = document.getElementById("task-form");
const taskInput = document.getElementById("task-input");
const taskList = document.getElementById("task-list");

// Add task to Realtime Database
taskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const taskText = taskInput.value.trim();
  if (!taskText) return;

  try {
    await push(tasksRef, {
      title: taskText,
      createdAt: Date.now()
    });
    taskInput.value = "";
  } catch (error) {
    console.error("Error adding task:", error);
  }
});

// Listen for real-time updates
onValue(tasksRef, (snapshot) => {
  taskList.innerHTML = "";
  const data = snapshot.val();
  if (!data) return;

  const entries = Object.entries(data).sort(
    (a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0)
  );

  for (const [id, taskData] of entries) {
    const li = document.createElement("li");

    const titleSpan = document.createElement("span");
    titleSpan.textContent = taskData.title;

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete-btn";
    deleteBtn.textContent = "Delete";
    deleteBtn.dataset.id = id;

    li.appendChild(titleSpan);
    li.appendChild(deleteBtn);
    taskList.appendChild(li);
  }
});

// Delete task from Realtime Database
taskList.addEventListener("click", async (e) => {
  if (e.target.classList.contains("delete-btn")) {
    const id = e.target.dataset.id;
    try {
      await remove(ref(db, `tasks/${id}`));
    } catch (error) {
      console.error("Error deleting task:", error);
    }
  }
});