(function (global) {
  const PET_STAGES = [
    {
      minDays: 30,
      stage: 5,
      stageName: "Cyan Ember",
      emoji: "🔥",
      colorTheme: "#22d3ee",
      gifUrl: "/assets/streak/flame_cyan.gif",
      staticImage: "/assets/streak/flame_cyan.png",
      statusText: "Check back for updates",
    },
    {
      minDays: 14,
      stage: 4,
      stageName: "Electric Blaze",
      emoji: "🔥",
      colorTheme: "#3b82f6",
      gifUrl: "/assets/streak/flame_blue.gif",
      staticImage: "/assets/streak/flame_blue.png",
      statusText: "Unstoppable fire",
    },
    {
      minDays: 7,
      stage: 3,
      stageName: "Cosmic Violet",
      emoji: "🔥",
      colorTheme: "#c084fc",
      gifUrl: "/assets/streak/flame_purple.gif",
      staticImage: "/assets/streak/flame_purple.png",
      statusText: "Blazing strong",
    },
    {
      minDays: 3,
      stage: 2,
      stageName: "Wildfire",
      emoji: "🔥",
      colorTheme: "#f97316",
      gifUrl: "/assets/streak/flame_orange.gif",
      staticImage: "/assets/streak/flame_orange.png",
      statusText: "Heating up",
    },
    {
      minDays: 0,
      stage: 1,
      stageName: "Little Spark",
      emoji: "✨",
      colorTheme: "#eab308",
      gifUrl: "/assets/streak/flame_yellow.gif",
      staticImage: "/assets/streak/flame_yellow.png",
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

    const img = document.createElement("img");
    img.src = pet.gifUrl;
    img.alt = pet.stageName;
    img.className = "streak-pet-img";
    img.addEventListener("error", function handleImgError() {
      if (pet.staticImage && img.getAttribute("data-tried-static") !== "1") {
        img.setAttribute("data-tried-static", "1");
        img.src = pet.staticImage;
        return;
      }
      img.remove();
      const fallback = document.createElement("span");
      fallback.className = "streak-pet-fallback";
      fallback.setAttribute("aria-hidden", "true");
      fallback.textContent = pet.emoji || "🔥";
      media.appendChild(fallback);
    });
    media.appendChild(img);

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
