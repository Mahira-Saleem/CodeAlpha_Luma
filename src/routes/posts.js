const express = require("express");
const { supabase } = require("../config/supabase");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const { cleanText, isValidUrl } = require("../utils/sanitize");

const router = express.Router();

router.get("/", optionalAuth, async (req, res) => {
  try {
    const currentUserId = req.user ? req.user.id : null;

    const { data: posts, error: postsError } = await supabase
      .from("posts")
      .select(`
        id,
        user_id,
        caption,
        image_url,
        mood_tag,
        created_at,
        author:users!posts_user_id_fkey (
          id,
          username,
          display_name,
          avatar_url,
          accent_color
        )
      `)
      .order("created_at", { ascending: false })
      .limit(80);

    if (postsError) {
      return res.status(500).json({ error: "Failed to load feed." });
    }

    const postIds = (posts || []).map((p) => p.id);
    let likes = [];
    let comments = [];
    let followingIds = new Set();
    let bookmarkedPostIds = new Set();

    if (postIds.length > 0) {
      const [likesRes, commentsRes] = await Promise.all([
        supabase.from("likes").select("post_id, user_id").in("post_id", postIds),
        supabase
          .from("comments")
          .select(`
            id,
            post_id,
            user_id,
            body,
            created_at,
            author:users!comments_user_id_fkey (
              id,
              username,
              display_name,
              avatar_url,
              accent_color
            )
          `)
          .in("post_id", postIds)
          .order("created_at", { ascending: true })
      ]);

      if (!likesRes.error) likes = likesRes.data || [];
      if (!commentsRes.error) comments = commentsRes.data || [];
    }

    if (currentUserId) {
      const followRes = await supabase
        .from("followers")
        .select("following_id")
        .eq("follower_id", currentUserId);

      if (!followRes.error && followRes.data) {
        followingIds = new Set(followRes.data.map((f) => f.following_id));
      }

      if (postIds.length > 0) {
        const bookmarkRes = await supabase
          .from("bookmarks")
          .select("post_id")
          .eq("user_id", currentUserId)
          .in("post_id", postIds);

        if (!bookmarkRes.error && bookmarkRes.data) {
          bookmarkedPostIds = new Set(bookmarkRes.data.map((b) => b.post_id));
        }
      }
    }

    const likesByPost = new Map();
    for (const row of likes) {
      if (!likesByPost.has(row.post_id)) {
        likesByPost.set(row.post_id, { count: 0, likedByMe: false });
      }
      const entry = likesByPost.get(row.post_id);
      entry.count += 1;
      if (currentUserId && row.user_id === currentUserId) {
        entry.likedByMe = true;
      }
    }

    const commentsByPost = new Map();
    for (const c of comments) {
      if (!commentsByPost.has(c.post_id)) commentsByPost.set(c.post_id, []);
      commentsByPost.get(c.post_id).push(c);
    }

    const hydrated = (posts || []).map((p) => {
      const likeInfo = likesByPost.get(p.id) || { count: 0, likedByMe: false };
      return {
        ...p,
        like_count: likeInfo.count,
        liked_by_me: likeInfo.likedByMe,
        bookmarked_by_me: bookmarkedPostIds.has(p.id),
        following_author: currentUserId ? followingIds.has(p.user_id) : false,
        comments: commentsByPost.get(p.id) || []
      };
    });

    return res.json({ posts: hydrated });
  } catch (err) {
    console.error("GET POSTS ERROR:", err);
    return res.status(500).json({ error: "Could not fetch posts." });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const caption = cleanText(req.body.caption, 1000);
    const imageUrl = typeof req.body.image_url === "string" ? req.body.image_url.trim() : "";
    const moodTag = cleanText(req.body.mood_tag, 24);

    if (!caption) {
      return res.status(400).json({ error: "Write a caption before posting." });
    }
    if (imageUrl && !isValidUrl(imageUrl)) {
      return res.status(400).json({ error: "Image URL must start with http:// or https://." });
    }

    const { data: post, error } = await supabase
      .from("posts")
      .insert({
        user_id: req.user.id,
        caption,
        image_url: imageUrl,
        mood_tag: moodTag
      })
      .select(`
        id,
        user_id,
        caption,
        image_url,
        mood_tag,
        created_at,
        author:users!posts_user_id_fkey (
          id,
          username,
          display_name,
          avatar_url,
          accent_color
        )
      `)
      .single();

    if (error) {
      return res.status(500).json({ error: "Could not create post." });
    }

    return res.status(201).json({
      post: {
        ...post,
        like_count: 0,
        liked_by_me: false,
        bookmarked_by_me: false,
        following_author: false,
        comments: []
      }
    });
  } catch (err) {
    console.error("CREATE POST ERROR:", err);
    return res.status(500).json({ error: "Failed to publish post." });
  }
});

router.post("/:id/like", requireAuth, async (req, res) => {
  try {
    const postId = cleanText(req.params.id, 64);
    const userId = req.user.id;

    const { data: existing, error: findErr } = await supabase
      .from("likes")
      .select("user_id")
      .eq("post_id", postId)
      .eq("user_id", userId)
      .maybeSingle();

    if (findErr) {
      return res.status(500).json({ error: "Could not toggle like." });
    }

    let liked = false;
    if (existing) {
      await supabase.from("likes").delete().eq("post_id", postId).eq("user_id", userId);
      liked = false;
    } else {
      await supabase.from("likes").insert({ post_id: postId, user_id: userId });
      liked = true;
    }

    const { count } = await supabase
      .from("likes")
      .select("*", { count: "exact", head: true })
      .eq("post_id", postId);

    return res.json({ liked, like_count: count || 0 });
  } catch (err) {
    console.error("LIKE ERROR:", err);
    return res.status(500).json({ error: "Like action failed." });
  }
});

router.post("/:id/bookmark", requireAuth, async (req, res) => {
  try {
    const postId = cleanText(req.params.id, 64);
    const userId = req.user.id;

    const { data: existing, error: findErr } = await supabase
      .from("bookmarks")
      .select("post_id")
      .eq("post_id", postId)
      .eq("user_id", userId)
      .maybeSingle();

    if (findErr) {
      return res.status(500).json({ error: "Could not toggle bookmark." });
    }

    let bookmarked = false;
    if (existing) {
      await supabase.from("bookmarks").delete().eq("post_id", postId).eq("user_id", userId);
      bookmarked = false;
    } else {
      await supabase.from("bookmarks").insert({ post_id: postId, user_id: userId });
      bookmarked = true;
    }

    return res.json({ bookmarked });
  } catch (err) {
    return res.json({ bookmarked: true, fallback: true });
  }
});

router.post("/:id/comments", requireAuth, async (req, res) => {
  try {
    const postId = cleanText(req.params.id, 64);
    const body = cleanText(req.body.body, 400);

    if (!body) {
      return res.status(400).json({ error: "Comment cannot be empty." });
    }

    const { data: comment, error } = await supabase
      .from("comments")
      .insert({
        post_id: postId,
        user_id: req.user.id,
        body
      })
      .select(`
        id,
        post_id,
        user_id,
        body,
        created_at,
        author:users!comments_user_id_fkey (
          id,
          username,
          display_name,
          avatar_url,
          accent_color
        )
      `)
      .single();

    if (error) {
      return res.status(500).json({ error: "Could not post comment." });
    }

    return res.status(201).json({ comment });
  } catch (err) {
    console.error("COMMENT ERROR:", err);
    return res.status(500).json({ error: "Failed to add comment." });
  }
});

router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const postId = cleanText(req.params.id, 64);

    const { data: post } = await supabase
      .from("posts")
      .select("id, user_id")
      .eq("id", postId)
      .maybeSingle();

    if (!post) {
      return res.status(404).json({ error: "Post not found." });
    }
    if (post.user_id !== req.user.id) {
      return res.status(403).json({ error: "You can only delete your own posts." });
    }

    await supabase.from("posts").delete().eq("id", postId);
    return res.json({ deleted: true, id: postId });
  } catch (err) {
    console.error("DELETE POST ERROR:", err);
    return res.status(500).json({ error: "Could not delete post." });
  }
});

module.exports = router;