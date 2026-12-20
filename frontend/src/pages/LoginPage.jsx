import { loginUser } from "../services/authApi";
import { LoginTemplate } from "../components/LoginTemplate.tsx";
import { isMockApiEnabled } from "../mock/mockApi";

const demoHint = (
  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "#94a3b8", textAlign: "center" }}>
    Demo mode: sign in as <strong style={{ color: "#e2e8f0" }}>admin</strong> with any password.
    All readings are simulated. Use your real DRUMS password to also open Remote.It Devices.
  </p>
);

export default function LoginPage({ onLogin }) {
  const submit = async ({ username, password }) => {
    const authenticatedSession = await loginUser(username.trim(), password);
    onLogin(authenticatedSession);
  };

  return (
    <LoginTemplate
      logoSrc="/DRUMS_logo.png"
      logoAlt="DRUMS"
      defaultUsername="admin"
      onSubmit={submit}
      footerContent={isMockApiEnabled() ? demoHint : undefined}
    />
  );
}
