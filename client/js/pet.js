(function () {
  async function loadPet() {
    try {
      const pet = await fetchPet();
      document.getElementById("pet-name").textContent = pet.petName || "Eggy";
      const visualEl = document.getElementById("pet-stage-visual");
      if (typeof renderStreakPetVisual === "function") {
        renderStreakPetVisual(visualEl, pet);
      } else {
        visualEl.textContent = pet.emoji || "🥚";
      }
      document.getElementById("pet-current-streak").textContent = pet.currentStreak || 0;
      document.getElementById("pet-stage-label").textContent =
        `Stage ${pet.stage || 1} of ${pet.totalStages || 5} · ${pet.stageName || "Mystery Egg"}`;
      document.getElementById("pet-xp").textContent = pet.experiencePoints || 0;
      document.getElementById("rename-pet-input").value = pet.petName || "Eggy";

      const list = document.getElementById("milestone-list");
      list.innerHTML = (pet.milestones || []).map((milestone) => `
        <div class="milestone ${milestone.unlocked ? "is-unlocked" : ""}">
          <span>${milestone.unlocked ? "✓" : milestone.targetDays}</span>
          <div><strong>${milestone.targetDays}-Day Milestone</strong><small>${milestone.unlocked ? "Unlocked" : `${milestone.daysLeft} days left`}</small></div>
        </div>
      `).join("");
    } catch (error) {
      document.getElementById("pet-name").textContent = "Pet unavailable";
      document.getElementById("pet-stage-visual").textContent = "!";
      document.getElementById("pet-current-streak").textContent = "—";
      document.getElementById("pet-stage-label").textContent = "Pet progress could not be loaded.";
      document.getElementById("pet-xp").textContent = "—";
      document.getElementById("milestone-list").replaceChildren();
      document.getElementById("pet-load-status").textContent = error.message;
      document.getElementById("pet-load-status").classList.add("is-error");
      document.querySelectorAll("#rename-pet-form input, #rename-pet-form button").forEach((control) => {
        control.disabled = true;
      });
    }
  }

  document.getElementById("rename-pet-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.getElementById("rename-pet-input");
    if (!input.value.trim()) return;
    try {
      await updatePet({ petName: input.value.trim() });
      await loadPet();
    } catch (error) {
      window.alert(error.message);
    }
  });

  loadPet();
})();
