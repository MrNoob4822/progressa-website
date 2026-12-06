(function (global) {
  const PET_STAGES = [
    {
      minDays: 30,
      stage: 5,
      stageName: "Cyan Ember",
      emoji: "🔥",
      colorTheme: "#22d3ee",
      gifUrl: null,
      staticImage: null,
      statusText: "Blazing legend",
    },
    {
      minDays: 14,
      stage: 4,
      stageName: "Blaze Chick",
      emoji: "🔥",
      colorTheme: "#ef4444",
      gifUrl: null,
      staticImage: null,
      statusText: "Unstoppable fire",
    },
    {
      minDays: 7,
      stage: 3,
      stageName: "Sunny Chick",
      emoji: "🐥",
      colorTheme: "#eab308",
      gifUrl: null,
      staticImage: null,
      statusText: "Blazing strong",
    },
    {
      minDays: 3,
      stage: 2,
      stageName: "Hatchling",
      emoji: "🐣",
      colorTheme: "#f97316",
      gifUrl: null,
      staticImage: null,
      statusText: "Heating up",
    },
    {
      minDays: 0,
      stage: 1,
      stageName: "Mystery Egg",
      emoji: "🥚",
      colorTheme: "#d97706",
      gifUrl: null,
      staticImage: null,
      statusText: "Kindling",
    },
  ];

  function getPetStageInfo(currentStreak = 0) {
    const streak = Math.max(0, Number(currentStreak) || 0);
    const match = PET_STAGES.find((s) => streak >= s.minDays) || PET_STAGES[PET_STAGES.length - 1];

    return {
      stage: match.stage,
      totalStages: PET_STAGES.length,
      stageName: match.stageName,
      emoji: match.emoji,
      gifUrl: match.gifUrl,
      staticImage: match.staticImage,
      colorTheme: match.colorTheme,
      statusText: match.statusText,
      displayLabel: `Stage ${match.stage} of ${PET_STAGES.length} • ${match.stageName}`,
    };
  }

  function resolvePetInfo(currentStreakOrPet) {
    if (currentStreakOrPet && typeof currentStreakOrPet === "object") {
      const base = getPetStageInfo(currentStreakOrPet.currentStreak || 0);
      return {
        ...base,
        ...currentStreakOrPet,
      };
    }
    return getPetStageInfo(currentStreakOrPet);
  }

  function createStreakPetCardElement(currentStreakOrPet = 0) {
    const pet = resolvePetInfo(currentStreakOrPet);

    const card = document.createElement("div");
    card.className = `streak-pet-card streak-pet-stage-${pet.stage}`;

    const media = document.createElement("div");
    media.className = "streak-pet-media";
    if (typeof renderStreakPetVisual === "function") {
      renderStreakPetVisual(media, pet);
    } else {
      const fallback = document.createElement("span");
      fallback.className = "streak-pet-fallback";
      fallback.setAttribute("aria-hidden", "true");
      fallback.textContent = pet.emoji || "🔥";
      media.appendChild(fallback);
    }

    const title = document.createElement("h3");
    title.className = "streak-pet-title";
    title.style.color = pet.colorTheme;
    title.textContent = pet.stageName;

    const label = document.createElement("p");
    label.className = "streak-pet-label";
    label.textContent = pet.displayLabel;

    const status = document.createElement("span");
    status.className = "streak-pet-status";
    status.textContent = pet.statusText;

    card.appendChild(media);
    card.appendChild(title);
    card.appendChild(label);
    card.appendChild(status);

    return card;
  }

  function renderStreakPetCard(containerOrSelector, currentStreakOrPet = 0) {
    const container =
      typeof containerOrSelector === "string"
        ? document.querySelector(containerOrSelector)
        : containerOrSelector;
    if (!container) return null;

    const card = createStreakPetCardElement(currentStreakOrPet);
    container.replaceChildren(card);
    return card;
  }

  global.StreakPet = {
    PET_STAGES,
    getPetStageInfo,
    createStreakPetCardElement,
    renderStreakPetCard,
  };
})(window);
