const state = {
  currentUser: null,
  posts: [],
  discoverUsers: [],
  activeFilter: "all",
  searchQuery: "",
  selectedMood: "Cozy",
  authMode: "login",
  viewingUsername: null,
  profileCache: null,
  localSavedIds: new Set(JSON.parse(localStorage.getItem("luma_saved_posts") || "[]"))
};

const els = {
  postsStream: document.getElementById("postsStream"),
  discoverPeopleStrip: document.getElementById("discoverPeopleStrip"),
  composerCard: document.getElementById("composerCard"),
  composerAvatar: document.getElementById("composerAvatar"),
  postCaptionInput: document.getElementById("postCaptionInput"),
  postImageInput: document.getElementById("postImageInput"),
  captionCounter: document.getElementById("captionCounter"),
  publishPostBtn: document.getElementById("publishPostBtn"),
  moodSelector: document.getElementById("moodSelector"),
  filterBar: document.getElementById("filterBar"),
  feedSearchInput: document.getElementById("feedSearchInput"),
  authHeaderActions: document.getElementById("authHeaderActions"),
  openLoginBtn: document.getElementById("openLoginBtn"),
  openSignupBtn: document.getElementById("openSignupBtn"),
  sideAuthBtn: document.getElementById("sideAuthBtn"),
  profileActions: document.getElementById("profileActions"),
  profileAvatarLg: document.getElementById("profileAvatarLg"),
  profileDisplayName: document.getElementById("profileDisplayName"),
  profileUsername: document.getElementById("profileUsername"),
  profileBio: document.getElementById("profileBio"),
  statPostsCount: document.getElementById("statPostsCount"),
  statFollowersCount: document.getElementById("statFollowersCount"),
  statFollowingCount: document.getElementById("statFollowingCount"),
  profileMiniGrid: document.getElementById("profileMiniGrid"),
  gridCountBadge: document.getElementById("gridCountBadge"),

  authModal: document.getElementById("authModal"),
  authModalTitle: document.getElementById("authModalTitle"),
  tabLogin: document.getElementById("tabLogin"),
  tabSignup: document.getElementById("tabSignup"),
  displayNameGroup: document.getElementById("displayNameGroup"),
  usernameGroup: document.getElementById("usernameGroup"),
  authForm: document.getElementById("authForm"),
  authErrorMsg: document.getElementById("authErrorMsg"),
  authSubmitBtn: document.getElementById("authSubmitBtn"),

  editProfileModal: document.getElementById("editProfileModal"),
  editProfileForm: document.getElementById("editProfileForm"),
  editDisplayName: document.getElementById("editDisplayName"),
  editBio: document.getElementById("editBio"),
  editAvatarUrl: document.getElementById("editAvatarUrl"),

  connectionsModal: document.getElementById("connectionsModal"),
  connectionsModalTitle: document.getElementById("connectionsModalTitle"),
  connectionsListBody: document.getElementById("connectionsListBody"),

  activityDrawer: document.getElementById("activityDrawer"),
  activityListBody: document.getElementById("activityListBody"),
  openActivityBtn: document.getElementById("openActivityBtn"),

  toastBanner: document.getElementById("toastBanner")
};

function showToast(message) {
  els.toastBanner.textContent = message;
  els.toastBanner.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    els.toastBanner.classList.add("hidden");
  }, 2200);
}

function initialsFrom(name = "L") {
  return (name || "L").trim().slice(0, 2).toUpperCase();
}

function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function isPostSaved(post) {
  return Boolean(post.bookmarked_by_me || state.localSavedIds.has(post.id));
}

function persistLocalSaved() {
  localStorage.setItem("luma_saved_posts", JSON.stringify([...state.localSavedIds]));
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Request failed.");
  }
  return data;
}

async function loadSession() {
  try {
    const data = await apiFetch("/api/auth/me");
    state.currentUser = data.user || null;
  } catch {
    state.currentUser = null;
  }
  renderAuthUI();
}

async function loadFeed() {
  try {
    const data = await apiFetch("/api/posts");
    state.posts = data.posts || [];
  } catch (err) {
    els.postsStream.innerHTML = `<div class="glass-card empty-state">${err.message}</div>`;
    return;
  }
  renderPosts();
}

async function loadDiscoverPeople() {
  try {
    const data = await apiFetch("/api/users/discover");
    state.discoverUsers = data.users || [];
  } catch {
    state.discoverUsers = [];
  }
  renderDiscoverPeople();
}

async function loadProfile(username) {
  const target = username || (state.currentUser && state.currentUser.username);
  if (!target) {
    state.profileCache = null;
    renderGuestProfile();
    return;
  }

  try {
    const data = await apiFetch(`/api/users/${encodeURIComponent(target)}`);
    state.profileCache = data;
    renderProfile(data);
  } catch {
    renderGuestProfile();
  }
}

function renderAuthUI() {
  const user = state.currentUser;
  els.composerCard.classList.toggle("hidden", !user);

  if (user) {
    els.composerAvatar.textContent = initialsFrom(user.display_name || user.username);
    els.composerAvatar.style.background = user.accent_color || "var(--blush)";
    els.authHeaderActions.innerHTML = `
      <button type="button" class="btn btn-soft" id="drawerTriggerBtn">Activity</button>
      <button type="button" class="btn btn-soft" id="logoutBtn">Sign Out</button>
    `;
    document.getElementById("drawerTriggerBtn").addEventListener("click", openActivityDrawer);
    document.getElementById("logoutBtn").addEventListener("click", handleLogout);
  } else {
    els.authHeaderActions.innerHTML = `
      <button type="button" class="btn btn-soft" id="drawerTriggerBtn">Activity</button>
      <button type="button" class="btn btn-soft" id="headerLoginBtn">Sign In</button>
      <button type="button" class="btn btn-primary" id="headerSignupBtn">Join Luma</button>
    `;
    document.getElementById("drawerTriggerBtn").addEventListener("click", openActivityDrawer);
    document.getElementById("headerLoginBtn").addEventListener("click", () => openAuthModal("login"));
    document.getElementById("headerSignupBtn").addEventListener("click", () => openAuthModal("signup"));
  }
}

function renderGuestProfile() {
  els.profileAvatarLg.textContent = "✦";
  els.profileAvatarLg.style.background = "var(--lilac)";
  els.profileDisplayName.textContent = "Guest Explorer";
  els.profileUsername.textContent = "@guest";
  els.profileBio.textContent =
    "Sign in or create an account to post moments, follow people, like posts, and save favorites.";
  els.statPostsCount.textContent = "0";
  els.statFollowersCount.textContent = "0";
  els.statFollowingCount.textContent = "0";
  els.gridCountBadge.textContent = "0";
  els.profileMiniGrid.innerHTML = `<div class="muted-note">Sign in to view your grid.</div>`;
  els.profileActions.innerHTML = `
    <button type="button" class="btn btn-primary full-width" id="guestPanelAuthBtn">
      Create or Sign In
    </button>
  `;
  document.getElementById("guestPanelAuthBtn").addEventListener("click", () => openAuthModal("signup"));
}

function renderProfile(data) {
  const { profile, stats, posts, is_following } = data;
  const isMe = state.currentUser && state.currentUser.id === profile.id;

  els.profileAvatarLg.style.background = profile.accent_color || "var(--peach)";
  els.profileAvatarLg.innerHTML = profile.avatar_url
    ? `<img src="${escapeAttr(profile.avatar_url)}" alt="${escapeAttr(profile.display_name)}" />`
    : initialsFrom(profile.display_name || profile.username);

  els.profileDisplayName.textContent = profile.display_name;
  els.profileUsername.textContent = `@${profile.username}`;
  els.profileBio.textContent = profile.bio || "Sharing little everyday moments.";

  els.statPostsCount.textContent = stats.posts;
  els.statFollowersCount.textContent = stats.followers;
  els.statFollowingCount.textContent = stats.following;
  els.gridCountBadge.textContent = posts.length;

  if (isMe) {
    els.profileActions.innerHTML = `
      <button type="button" class="btn btn-soft full-width" id="editProfileOpenBtn">Edit Profile</button>
    `;
    document.getElementById("editProfileOpenBtn").addEventListener("click", openEditProfileModal);
  } else {
    els.profileActions.innerHTML = `
      <button type="button" class="btn ${is_following ? "btn-soft btn-follow is-following" : "btn-primary"} full-width" id="panelFollowBtn">
        ${is_following ? "Following" : "Follow"}
      </button>
    `;
    document.getElementById("panelFollowBtn").addEventListener("click", () => handleFollowToggle(profile.id));
  }

  if (!posts.length) {
    els.profileMiniGrid.innerHTML = `<div class="muted-note">No posts yet.</div>`;
  } else {
    els.profileMiniGrid.innerHTML = posts
      .slice(0, 6)
      .map((p) =>
        p.image_url
          ? `<div class="mini-tile"><img src="${escapeAttr(p.image_url)}" alt="Post preview" /></div>`
          : `<div class="mini-tile">${escapeHtml((p.caption || "").slice(0, 38))}</div>`
      )
      .join("");
  }
}

function renderDiscoverPeople() {
  if (!state.discoverUsers.length) {
    els.discoverPeopleStrip.innerHTML = `<div class="muted-note">No other users yet. Open an incognito tab to create another account!</div>`;
    return;
  }

  els.discoverPeopleStrip.innerHTML = state.discoverUsers
    .map((u) => {
      const btnClass = u.is_following ? "btn btn-soft btn-follow is-following" : "btn btn-primary";
      return `
        <div class="person-card">
          <div class="avatar-badge" style="background:${escapeAttr(u.accent_color || "var(--blush)")}">
            ${u.avatar_url ? `<img src="${escapeAttr(u.avatar_url)}" alt="${escapeAttr(u.username)}" />` : initialsFrom(u.display_name || u.username)}
          </div>
          <button type="button" class="person-name author-btn" style="text-align:center" data-view-user="${escapeAttr(u.username)}">
            ${escapeHtml(u.display_name)}
          </button>
          <span class="person-handle">@${escapeHtml(u.username)}</span>
          <button type="button" class="${btnClass}" style="padding:6px 14px;font-size:0.78rem" data-follow-user="${escapeAttr(u.id)}">
            ${u.is_following ? "Following" : "Follow"}
          </button>
        </div>
      `;
    })
    .join("");

  els.discoverPeopleStrip.querySelectorAll("[data-follow-user]").forEach((btn) => {
    btn.addEventListener("click", () => handleFollowToggle(btn.dataset.followUser));
  });

  els.discoverPeopleStrip.querySelectorAll("[data-view-user]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.viewingUsername = btn.dataset.viewUser;
      loadProfile(btn.dataset.viewUser);
    });
  });
}

function getFilteredPosts() {
  return state.posts.filter((post) => {
    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      const authorMatch =
        (post.author?.username || "").toLowerCase().includes(q) ||
        (post.author?.display_name || "").toLowerCase().includes(q);
      const captionMatch = (post.caption || "").toLowerCase().includes(q);
      if (!authorMatch && !captionMatch) return false;
    }

    if (state.activeFilter === "following") {
      return Boolean(post.following_author || (state.currentUser && post.user_id === state.currentUser.id));
    }
    if (state.activeFilter === "saved") {
      return isPostSaved(post);
    }
    if (["Cozy", "Daily", "Inspo"].includes(state.activeFilter)) {
      return (post.mood_tag || "").toLowerCase() === state.activeFilter.toLowerCase();
    }
    return true;
  });
}

function renderPosts() {
  const list = getFilteredPosts();
  if (!list.length) {
    els.postsStream.innerHTML = `<div class="glass-card empty-state">No moments match this filter yet.</div>`;
    return;
  }

  els.postsStream.innerHTML = list
    .map((post) => {
      const saved = isPostSaved(post);
      const author = post.author || { username: "member", display_name: "Member", accent_color: "#fde8ef" };
      const isMine = state.currentUser && post.user_id === state.currentUser.id;
      const commentsHtml = (post.comments || [])
        .map(
          (c) => `
          <div class="comment-item">
            <strong>@${escapeHtml(c.author?.username || "user")}</strong>
            <span>${escapeHtml(c.body)}</span>
          </div>
        `
        )
        .join("");

      return `
        <article class="post-card" data-post-id="${escapeAttr(post.id)}">
          <div class="post-header">
            <div class="post-author-meta">
              <div class="avatar-badge sm" style="background:${escapeAttr(author.accent_color || "var(--blush)")}">
                ${initialsFrom(author.display_name || author.username)}
              </div>
              <div>
                <button type="button" class="author-btn" data-view-user="${escapeAttr(author.username)}">
                  ${escapeHtml(author.display_name)} <span style="color:var(--muted);font-weight:500">@${escapeHtml(author.username)}</span>
                </button>
                <span class="post-time">${formatTime(post.created_at)}</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              ${post.mood_tag ? `<span class="pill-tag pill-peach">${escapeHtml(post.mood_tag)}</span>` : ""}
              ${
                !isMine && state.currentUser
                  ? `<button type="button" class="btn ${post.following_author ? "btn-soft btn-follow is-following" : "btn-soft"}" style="padding:5px 11px;font-size:0.76rem" data-follow-user="${escapeAttr(post.user_id)}">
                      ${post.following_author ? "Following" : "Follow"}
                    </button>`
                  : ""
              }
            </div>
          </div>

          <p class="post-caption">${escapeHtml(post.caption)}</p>

          ${
            post.image_url
              ? `<div class="post-image-wrap"><img src="${escapeAttr(post.image_url)}" alt="Post photo" loading="lazy" /></div>`
              : ""
          }

          <div class="post-actions">
            <div class="action-group">
              <button type="button" class="action-btn ${post.liked_by_me ? "liked" : ""}" data-like-post="${escapeAttr(post.id)}">
                <span>${post.liked_by_me ? "♥" : "♡"}</span>
                <span>${post.like_count || 0}</span>
              </button>
              <button type="button" class="action-btn" data-focus-comment="${escapeAttr(post.id)}">
                <span>💬</span>
                <span>${(post.comments || []).length}</span>
              </button>
            </div>

            <div class="action-group">
              <button type="button" class="action-btn ${saved ? "saved" : ""}" data-save-post="${escapeAttr(post.id)}">
                <span>${saved ? "Saved" : "Save"}</span>
              </button>
              ${
                isMine
                  ? `<button type="button" class="action-btn" data-delete-post="${escapeAttr(post.id)}">Delete</button>`
                  : ""
              }
            </div>
          </div>

          <div class="comments-box">
            ${commentsHtml}
            ${
              state.currentUser
                ? `<form class="comment-form" data-comment-form="${escapeAttr(post.id)}">
                    <input type="text" maxlength="400" placeholder="Add a sweet note..." required />
                    <button type="submit" class="btn btn-soft" style="padding:7px 14px;font-size:0.8rem">Reply</button>
                  </form>`
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");

  bindPostEvents();
}

function bindPostEvents() {
  els.postsStream.querySelectorAll("[data-like-post]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!state.currentUser) return openAuthModal("login");
      const postId = btn.dataset.likePost;
      const post = state.posts.find((p) => String(p.id) === String(postId));
      if (!post) return;

      const prevLiked = post.liked_by_me;
      const prevCount = post.like_count || 0;
      post.liked_by_me = !prevLiked;
      post.like_count = post.liked_by_me ? prevCount + 1 : Math.max(0, prevCount - 1);
      renderPosts();

      try {
        const res = await apiFetch(`/api/posts/${encodeURIComponent(postId)}/like`, { method: "POST" });
        post.liked_by_me = res.liked;
        post.like_count = res.like_count;
        renderPosts();
      } catch (err) {
        post.liked_by_me = prevLiked;
        post.like_count = prevCount;
        renderPosts();
        showToast(err.message);
      }
    });
  });

  els.postsStream.querySelectorAll("[data-save-post]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.savePost;
      if (state.localSavedIds.has(id)) {
        state.localSavedIds.delete(id);
        showToast("Removed from Saved");
      } else {
        state.localSavedIds.add(id);
        showToast("Saved to your collection");
      }
      persistLocalSaved();
      renderPosts();
      if (state.currentUser) {
        apiFetch(`/api/posts/${encodeURIComponent(id)}/bookmark`, { method: "POST" }).catch(() => {});
      }
    });
  });

  els.postsStream.querySelectorAll("[data-follow-user]").forEach((btn) => {
    btn.addEventListener("click", () => handleFollowToggle(btn.dataset.followUser));
  });

  els.postsStream.querySelectorAll("[data-view-user]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.viewingUsername = btn.dataset.viewUser;
      loadProfile(btn.dataset.viewUser);
    });
  });

  els.postsStream.querySelectorAll("[data-focus-comment]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.currentUser) return openAuthModal("login");
      const card = btn.closest(".post-card");
      card?.querySelector(".comment-form input")?.focus();
    });
  });

  els.postsStream.querySelectorAll("[data-comment-form]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.currentUser) return openAuthModal("login");
      const postId = form.dataset.commentForm;
      const input = form.querySelector("input");
      const body = input.value.trim();
      if (!body) return;

      const post = state.posts.find((p) => String(p.id) === String(postId));
      const tempComment = {
        id: `temp-${Date.now()}`,
        body,
        author: { username: state.currentUser.username }
      };
      if (post) {
        post.comments = [...(post.comments || []), tempComment];
        renderPosts();
      }
      input.value = "";

      try {
        const res = await apiFetch(`/api/posts/${encodeURIComponent(postId)}/comments`, {
          method: "POST",
          body: JSON.stringify({ body })
        });
        if (post && res.comment) {
          post.comments = post.comments.map((c) => (c.id === tempComment.id ? res.comment : c));
          renderPosts();
        }
      } catch (err) {
        showToast(err.message);
        loadFeed();
      }
    });
  });

  els.postsStream.querySelectorAll("[data-delete-post]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const postId = btn.dataset.deletePost;
      state.posts = state.posts.filter((p) => String(p.id) !== String(postId));
      renderPosts();
      try {
        await apiFetch(`/api/posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
        showToast("Moment deleted");
        loadProfile(state.viewingUsername);
      } catch (err) {
        showToast(err.message);
        loadFeed();
      }
    });
  });
}

async function handleFollowToggle(targetUserId) {
  if (!state.currentUser) return openAuthModal("login");

  const person = state.discoverUsers.find((u) => String(u.id) === String(targetUserId));
  const nextFollow = person ? !person.is_following : true;

  state.discoverUsers = state.discoverUsers.map((u) =>
    String(u.id) === String(targetUserId) ? { ...u, is_following: nextFollow } : u
  );
  state.posts = state.posts.map((p) =>
    String(p.user_id) === String(targetUserId) ? { ...p, following_author: nextFollow } : p
  );
  renderDiscoverPeople();
  renderPosts();

  try {
    const res = await apiFetch(`/api/users/${encodeURIComponent(targetUserId)}/follow`, {
      method: "POST"
    });
    showToast(res.following ? "Following!" : "Unfollowed");
    loadProfile(state.viewingUsername);
  } catch (err) {
    showToast(err.message);
    Promise.all([loadDiscoverPeople(), loadFeed()]);
  }
}

async function handleLogout() {
  await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  state.currentUser = null;
  state.viewingUsername = null;
  renderAuthUI();
  renderGuestProfile();
  await Promise.all([loadDiscoverPeople(), loadFeed()]);
  showToast("Signed out");
}

function openAuthModal(mode = "login") {
  state.authMode = mode;
  const isSignup = mode === "signup";
  els.authModalTitle.textContent = isSignup ? "Create Your Luma Account" : "Welcome Back to Luma";
  els.tabLogin.classList.toggle("active", !isSignup);
  els.tabSignup.classList.toggle("active", isSignup);
  els.displayNameGroup.classList.toggle("hidden", !isSignup);
  els.usernameGroup.classList.toggle("hidden", !isSignup);
  els.authSubmitBtn.textContent = isSignup ? "Create Account" : "Sign In";
  els.authErrorMsg.classList.add("hidden");
  els.authModal.classList.remove("hidden");
}

function openEditProfileModal() {
  if (!state.currentUser) return;
  els.editDisplayName.value = state.currentUser.display_name || "";
  els.editBio.value = state.currentUser.bio || "";
  els.editAvatarUrl.value = state.currentUser.avatar_url || "";
  els.editProfileModal.classList.remove("hidden");
}

function openConnectionsModal(kind) {
  const cache = state.profileCache;
  if (!cache) return;
  const list = kind === "followers" ? cache.followers_list || [] : cache.following_list || [];
  els.connectionsModalTitle.textContent = kind === "followers" ? "Followers" : "Following";

  if (!list.length) {
    els.connectionsListBody.innerHTML = `<div class="muted-note">No connections to show yet.</div>`;
  } else {
    els.connectionsListBody.innerHTML = list
      .map(
        (u) => `
        <div class="connection-row">
          <div>
            <strong>${escapeHtml(u.display_name)}</strong>
            <div class="post-time">@${escapeHtml(u.username)}</div>
          </div>
          <button type="button" class="btn btn-soft" style="padding:5px 12px;font-size:0.78rem" data-pick-user="${escapeAttr(u.username)}">
            View
          </button>
        </div>
      `
      )
      .join("");

    els.connectionsListBody.querySelectorAll("[data-pick-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.viewingUsername = btn.dataset.pickUser;
        loadProfile(btn.dataset.pickUser);
        els.connectionsModal.classList.add("hidden");
      });
    });
  }

  els.connectionsModal.classList.remove("hidden");
}

async function openActivityDrawer() {
  els.activityDrawer.classList.remove("hidden");
  if (!state.currentUser) {
    els.activityListBody.innerHTML = `<div class="muted-note">Sign in to view your likes, comments, and followers.</div>`;
    return;
  }

  els.activityListBody.innerHTML = `<div class="muted-note">Loading updates...</div>`;
  try {
    const data = await apiFetch("/api/users/activity");
    const list = data.activities || [];
    if (!list.length) {
      els.activityListBody.innerHTML = `<div class="muted-note">No recent notifications yet.</div>`;
      return;
    }

    els.activityListBody.innerHTML = list
      .map(
        (act) => `
        <div class="activity-item">
          <div>
            <strong>@${escapeHtml(act.actor.username)}</strong> ${escapeHtml(act.text)}
            <span class="post-time">${formatTime(act.created_at)}</span>
          </div>
          <span class="pill-tag pill-lilac">${escapeHtml(act.type)}</span>
        </div>
      `
      )
      .join("");
  } catch {
    els.activityListBody.innerHTML = `<div class="muted-note">Could not load activity.</div>`;
  }
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str = "") {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

// Event Listeners
document.getElementById("brandHomeBtn").addEventListener("click", () => {
  state.viewingUsername = state.currentUser ? state.currentUser.username : null;
  state.activeFilter = "all";
  state.searchQuery = "";
  els.feedSearchInput.value = "";
  els.filterBar.querySelectorAll(".filter-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.filter === "all");
  });
  renderPosts();
  loadProfile(state.viewingUsername);
});

els.openLoginBtn.addEventListener("click", () => openAuthModal("login"));
els.openSignupBtn.addEventListener("click", () => openAuthModal("signup"));
els.sideAuthBtn.addEventListener("click", () => openAuthModal("signup"));
els.tabLogin.addEventListener("click", () => openAuthModal("login"));
els.tabSignup.addEventListener("click", () => openAuthModal("signup"));

document.getElementById("closeAuthModalBtn").addEventListener("click", () => {
  els.authModal.classList.add("hidden");
});

document.getElementById("closeEditModalBtn").addEventListener("click", () => {
  els.editProfileModal.classList.add("hidden");
});

document.getElementById("closeConnectionsModalBtn").addEventListener("click", () => {
  els.connectionsModal.classList.add("hidden");
});

document.getElementById("closeActivityDrawerBtn").addEventListener("click", () => {
  els.activityDrawer.classList.add("hidden");
});

document.getElementById("statFollowersBtn").addEventListener("click", () => openConnectionsModal("followers"));
document.getElementById("statFollowingBtn").addEventListener("click", () => openConnectionsModal("following"));
document.getElementById("statPostsBtn").addEventListener("click", () => {
  if (state.profileCache?.profile?.username) {
    els.feedSearchInput.value = state.profileCache.profile.username;
    state.searchQuery = state.profileCache.profile.username;
    renderPosts();
  }
});

els.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.authErrorMsg.classList.add("hidden");
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  const payload =
    state.authMode === "signup"
      ? {
          display_name: document.getElementById("authDisplayName").value.trim(),
          username: document.getElementById("authUsername").value.trim(),
          email,
          password
        }
      : { identifier: email, password };

  const endpoint = state.authMode === "signup" ? "/api/auth/register" : "/api/auth/login";

  try {
    const res = await apiFetch(endpoint, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.currentUser = res.user;
    state.viewingUsername = res.user.username;
    els.authModal.classList.add("hidden");
    els.authForm.reset();
    renderAuthUI();
    await Promise.all([loadDiscoverPeople(), loadFeed(), loadProfile(res.user.username)]);
    showToast(`Welcome, ${res.user.display_name}!`);
  } catch (err) {
    els.authErrorMsg.textContent = err.message;
    els.authErrorMsg.classList.remove("hidden");
  }
});

els.editProfileForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/users/me", {
      method: "PATCH",
      body: JSON.stringify({
        display_name: els.editDisplayName.value.trim(),
        bio: els.editBio.value.trim(),
        avatar_url: els.editAvatarUrl.value.trim()
      })
    });
    state.currentUser = res.user;
    els.editProfileModal.classList.add("hidden");
    await Promise.all([loadProfile(res.user.username), loadFeed(), loadDiscoverPeople()]);
    showToast("Profile updated");
  } catch (err) {
    showToast(err.message);
  }
});

els.postCaptionInput.addEventListener("input", () => {
  els.captionCounter.textContent = `${els.postCaptionInput.value.length} / 1000`;
});

els.moodSelector.querySelectorAll(".mood-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    els.moodSelector.querySelectorAll(".mood-chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    state.selectedMood = chip.dataset.mood;
  });
});

els.publishPostBtn.addEventListener("click", async () => {
  if (!state.currentUser) return openAuthModal("login");
  const caption = els.postCaptionInput.value.trim();
  const imageUrl = els.postImageInput.value.trim();
  if (!caption) return showToast("Write a caption first");

  try {
    const res = await apiFetch("/api/posts", {
      method: "POST",
      body: JSON.stringify({
        caption,
        image_url: imageUrl,
        mood_tag: state.selectedMood
      })
    });
    if (res.post) {
      state.posts = [res.post, ...state.posts];
      renderPosts();
    }
    els.postCaptionInput.value = "";
    els.postImageInput.value = "";
    els.captionCounter.textContent = "0 / 1000";
    loadProfile(state.viewingUsername);
    showToast("Moment shared!");
  } catch (err) {
    showToast(err.message);
  }
});

els.filterBar.querySelectorAll(".filter-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    els.filterBar.querySelectorAll(".filter-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.activeFilter = tab.dataset.filter;
    renderPosts();
  });
});

els.feedSearchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderPosts();
});

// Boot
(async function init() {
  await loadSession();
  if (state.currentUser) {
    state.viewingUsername = state.currentUser.username;
  }
  await Promise.all([
    loadDiscoverPeople(),
    loadFeed(),
    loadProfile(state.viewingUsername)
  ]);
})();