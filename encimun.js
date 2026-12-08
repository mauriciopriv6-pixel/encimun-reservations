const SUPABASE_URL = "https://tglmetohfrhwvpbukeva.supabase.co";

const SUPABASE_KEY = "sb_publishable_ihiKe3oqzQ8luiABYHV1GA_rudHPorT";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

console.log("Conexión de ENCIMUN preparada.");

document.addEventListener("submit", async (event) => {
  if (event.target.id !== "participantRegisterForm") return;

  event.preventDefault();

  const form = event.target;
  const message = document.getElementById("participantRegisterMessage");

  const fullName = document.getElementById("registerName").value.trim();
  const school = document.getElementById("registerSchool").value.trim();
  const email = document.getElementById("registerEmail").value.trim();
  const password = document.getElementById("registerPassword").value;
  const confirmPassword = document.getElementById("registerPasswordConfirm").value;
  const file = document.getElementById("registerProof").files[0];

  if (password !== confirmPassword) {
    message.textContent = "Las contraseñas no coinciden.";
    return;
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

  if (!file || !allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
    message.textContent = "Selecciona un comprobante JPG, PNG, WEBP o PDF de máximo 5 MB.";
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message.textContent = "Creando cuenta...";

  try {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          school: school
        }
      }
    });

    if (error) throw error;

    if (!data.user) {
      throw new Error("No se pudo crear la cuenta.");
    }

    if (!data.session) {
      message.textContent =
        "Cuenta creada. Confirma tu correo y después inicia sesión para subir tu comprobante.";
      return;
    }

    message.textContent = "Cuenta creada. Subiendo comprobante...";

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const proofPath = `${data.user.id}/${Date.now()}_${safeName}`;

    const { error: uploadError } = await db.storage
      .from("participant-proofs")
      .upload(proofPath, file, { upsert: false });

    if (uploadError) throw uploadError;

    const { error: pathError } = await db.rpc("set_own_proof_path", {
      p_path: proofPath
    });

    if (pathError) throw pathError;

    message.textContent =
      "¡Registro completado! Tu cuenta está pendiente de revisión por STAFF.";

    form.reset();

  } catch (error) {
    message.textContent = "Error: " + error.message;
  } finally {
    button.disabled = false;
  }
});

document.addEventListener("submit", async (event) => {
  const form = event.target;

  // INICIO DE SESIÓN DE PARTICIPANTES
  if (form.id === "participantLoginForm") {
    event.preventDefault();

    const message = document.getElementById("participantLoginMessage");
    const email = document.getElementById("participantEmail").value.trim();
    const password = document.getElementById("participantPassword").value;

    message.textContent = "Verificando acceso...";

    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      message.textContent = "Correo o contraseña incorrectos.";
      return;
    }

    const { data: profile, error: profileError } = await db
      .from("participant_profiles")
      .select("full_name, school, account_status, payment_status, proof_path")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile) {
      message.textContent = "No se encontró tu perfil. Contacta a Secretaría.";
      await db.auth.signOut();
      return;
    }

   sessionStorage.setItem("encimun_participant", "true");
window.location.href = "participante.html";

    const accountMessage = document.getElementById("participantAccountMessage");

    if (profile.account_status === "pending") {
      accountMessage.textContent =
        "Tu registro está pendiente de autorización por parte de STAFF.";
    } else if (profile.account_status === "rejected") {
      accountMessage.textContent =
        "Tu registro no fue aprobado. Contacta a Secretaría.";
    } else if (profile.account_status === "approved") {
      accountMessage.textContent =
        "Tu cuenta está aprobada. ¡Bienvenido a ENCIMUN!";
    }

    message.textContent = "";
  }

  // INICIO DE SESIÓN DE STAFF
  if (form.id === "staffLoginForm") {
    event.preventDefault();

    const message = document.getElementById("staffLoginMessage");
    const email = document.getElementById("staffEmail").value.trim();
    const password = document.getElementById("staffPassword").value;

    message.textContent = "Verificando acceso...";

    const { error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      message.textContent = "Correo o contraseña incorrectos.";
      return;
    }

    const { data: isAdmin, error: adminError } =
      await db.rpc("is_staff_admin");

    if (adminError || !isAdmin) {
      await db.auth.signOut();
      message.textContent = "No tienes autorización de STAFF.";
      return;
    }

    window.location.href = "staff.html";
  }
});
