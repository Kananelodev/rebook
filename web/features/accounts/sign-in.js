import { api, session } from "/web/lib/api.js";

// Where each demo role lands after sign-in. Add routes here as features ship.
const homeFor = (roles) => (roles.includes("creator") ? "/vault" : undefined);

const list = document.getElementById("profiles");
const status = document.getElementById("status");

function show(message, kind = "") {
  status.textContent = message;
  status.className = `status ${kind}`;
}

async function signIn(profile, button) {
  button.disabled = true;
  try {
    const { token } = await api("/sessions", { method: "POST", json: { userId: profile.userId } });
    session.save(token, profile.displayName);
    const home = homeFor(profile.roles);
    if (home) {
      window.location.assign(home);
    } else {
      show(`Signed in as ${profile.displayName}. Screens for this role are coming soon.`, "ok");
      button.disabled = false;
    }
  } catch (error) {
    show(error.message, "error");
    button.disabled = false;
  }
}

async function load() {
  try {
    const profiles = await api("/profiles");
    list.replaceChildren(...profiles.map((profile) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = profile.displayName;
      const roles = document.createElement("span");
      roles.className = "roles";
      roles.textContent = profile.roles.join(", ");
      button.append(roles);
      button.addEventListener("click", () => signIn(profile, button));
      item.append(button);
      return item;
    }));
  } catch (error) {
    list.replaceChildren();
    show(`Could not load demo profiles: ${error.message}`, "error");
  }
}

load();
