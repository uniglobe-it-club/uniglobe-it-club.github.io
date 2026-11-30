// supabase-config.js
const SUPABASE_URL = "https://oaldpctkunjddpcyoxuk.supabase.co";
const SUPABASE_KEY = "sb_publishable_OsXLlcLupQKgAw-VMyDP6w_xtgm_SJ5";
const ALLOWED_DOMAIN = "@uniglobecollege.edu.np";

// Initialize Supabase Client (requires @supabase/supabase-js CDN loaded first)
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Role hierarchy rank for UI permissions (actual security is enforced by Supabase RLS)
const ROLE_RANK = {
  visitor: 0,
  student: 1,
  club_member: 2,
  staff: 3,
  bod: 4,
  president: 5,
  admin: 6
};

function hasMinRole(userRole, requiredRole) {
  return (ROLE_RANK[userRole] ?? 0) >= (ROLE_RANK[requiredRole] ?? 0);
}

// Verifies session, enforces @uniglobecollege.edu.np domain, and fetches DB profile
async function getVerifiedProfile(redirectIfUnauth = true) {
  const { data: { session } } = await sb.auth.getSession();

  if (!session || !session.user) {
    if (redirectIfUnauth) window.location.href = "login.html";
    return null;
  }

  if (!session.user.email || !session.user.email.endsWith("@uniglobecollege.edu.np")) {
    await sb.auth.signOut();
    if (redirectIfUnauth) window.location.href = "login.html?error=domain";
    return null;
  }

  let { data: profile } = await sb
    .from("profiles")
    .select("*")
    .eq("id", session.user.id)
    .maybeSingle();

  if (!profile) {
    profile = {
      id: session.user.id,
      email: session.user.email,
      full_name: session.user.user_metadata?.full_name || "",
      role: "student",
      department: null,
      interest: null
    };
  }

  return { user: session.user, profile };
}

  // Fetch user's role from your profiles table
  const { data: profile } = await sb
    .from("profiles")
    .select("*")
    .eq("id", session.user.id)
    .single();

  return {
    user: session.user,
    profile: profile || {
      id: session.user.id,
      email: email,
      full_name: session.user.user_metadata?.full_name || email.split("@")[0],
      role: "student"
    }
  };
}
