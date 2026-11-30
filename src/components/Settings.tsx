import type { AppFontSize, AppSettings, Credential } from "@app-types/globals";
import { TRUSTEDROUTER_DEFAULT_BASE_URL, TRUSTEDROUTER_DEFAULT_MODEL } from "@utils/trustedRouter";
import { FolderOpen, Key, Moon, Settings as SettingsIcon, Sparkles, Sun, Type } from "lucide-react";
import { useEffect, useState } from "react";
import { CredentialsManager } from "./CredentialsManager";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { TrustedRouterModelPicker } from "./ui/trustedrouter-model-picker";

const applyTheme = (theme: "light" | "dark" | "system") => {
  const root = document.documentElement;
  if (theme === "system") {
    const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.classList.toggle("dark", isDark);
  } else {
    root.classList.toggle("dark", theme === "dark");
  }
};

const getCurrentTheme = (): "light" | "dark" | "system" => {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
};

const FONT_SIZE_PX: Record<AppFontSize, string> = {
  small: "14px",
  default: "16px",
  large: "17.5px",
  xlarge: "19px",
};

export const applyFontSize = (size: AppFontSize = "default") => {
  document.documentElement.style.fontSize = FONT_SIZE_PX[size] ?? FONT_SIZE_PX.default;
};

export function Settings() {
  const [settings, setSettings] = useState<AppSettings>({
    theme: getCurrentTheme() as "light" | "dark" | "system",
    fontSize: "default",
    enableNotifications: true,
    downloadPath: "",
  });

  const [loading, setLoading] = useState(true);
  const [credentials, setCredentials] = useState<Credential[]>([]);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const savedSettings = await window.electronAPI?.settings.load();
        if (savedSettings) {
          setSettings(savedSettings);
          applyTheme(savedSettings.theme);
          applyFontSize(savedSettings.fontSize);
        }
      } catch (error) {
        console.error("Failed to load settings:", error);
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
    window.electronAPI?.credentials.list().then((creds) => {
      setCredentials(
        creds.filter(
          (c) =>
            c.type === "openai" ||
            c.type === "anthropic" ||
            c.type === "openrouter" ||
            c.type === "trustedrouter" ||
            c.type === "apiKey" ||
            c.type === "custom"
        )
      );
    });
  }, []);

  useEffect(() => {
    applyTheme(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    applyFontSize(settings.fontSize);
  }, [settings.fontSize]);

  useEffect(() => {
    if (!loading) {
      window.electronAPI?.settings.save(settings).catch((error) => {
        console.error("Failed to auto-save settings:", error);
      });
    }
  }, [settings, loading]);

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Settings</h1>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="general" className="flex items-center gap-2">
              <SettingsIcon className="h-4 w-4" />
              General
            </TabsTrigger>
            <TabsTrigger value="credentials" className="flex items-center gap-2">
              <Key className="h-4 w-4" />
              Credentials
            </TabsTrigger>
            <TabsTrigger value="ai" className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              AI
            </TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-6">
            <Card className="p-6">
              <h2 className="text-xl font-semibold mb-6 flex items-center">
                <Sun className="h-5 w-5 mr-2" />
                Appearance
              </h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="theme" className="text-base">
                    Theme
                  </Label>
                  <Select
                    value={settings.theme}
                    onValueChange={(value: "light" | "dark" | "system") => {
                      setSettings({ ...settings, theme: value });
                    }}
                  >
                    <SelectTrigger id="theme" className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="light">
                        <div className="flex items-center">
                          <Sun className="h-4 w-4 mr-2" />
                          Light
                        </div>
                      </SelectItem>
                      <SelectItem value="dark">
                        <div className="flex items-center">
                          <Moon className="h-4 w-4 mr-2" />
                          Dark
                        </div>
                      </SelectItem>
                      <SelectItem value="system">System</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label htmlFor="fontSize" className="text-base flex items-center gap-2">
                      <Type className="h-4 w-4" />
                      Font Size
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Scales the entire application UI
                    </p>
                  </div>
                  <Select
                    value={settings.fontSize ?? "default"}
                    onValueChange={(value: AppFontSize) => {
                      setSettings({ ...settings, fontSize: value });
                    }}
                  >
                    <SelectTrigger id="fontSize" className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="small">
                        <span className="text-[13px]">Small</span>
                      </SelectItem>
                      <SelectItem value="default">
                        <span className="text-[15px]">Default</span>
                      </SelectItem>
                      <SelectItem value="large">
                        <span className="text-[16px]">Large</span>
                      </SelectItem>
                      <SelectItem value="xlarge">
                        <span className="text-[17px]">Extra Large</span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-xl font-semibold mb-6">Downloads</h2>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="downloadPath" className="text-base mb-2 block">
                    Download Location
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="downloadPath"
                      type="text"
                      value={settings.downloadPath || ""}
                      onChange={(e) => {
                        setSettings({ ...settings, downloadPath: e.target.value });
                      }}
                      placeholder="Enter download directory path"
                      className="flex-1"
                    />
                    <Button
                      onClick={async () => {
                        try {
                          const path = await window.electronAPI?.selectFolder?.();
                          if (path) {
                            setSettings({ ...settings, downloadPath: path });
                          }
                        } catch (error) {
                          console.error("Failed to select folder:", error);
                        }
                      }}
                      variant="outline"
                      size="sm"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    All downloads will be saved to this directory
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-xl font-semibold mb-6">Notifications</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="notifications" className="text-base">
                    Enable Notifications
                  </Label>
                  <Switch
                    id="notifications"
                    checked={settings.enableNotifications}
                    onCheckedChange={(checked) => {
                      setSettings({ ...settings, enableNotifications: checked });
                    }}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  Receive notifications for automation execution status and errors
                </p>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-xl font-semibold mb-6">About</h2>
              <div className="space-y-2">
                <p className="text-sm">
                  <span className="font-semibold">App Name:</span> Loopi
                </p>
                <p className="text-sm">
                  <span className="font-semibold">Version:</span> 1.10.4
                </p>
                <p className="text-sm">
                  <span className="font-semibold">Platform:</span> Workflow Automation
                </p>
                <p className="text-sm">
                  <span className="font-semibold">Developed by:</span> Loopi Team
                  <span className="text-xs text-muted-foreground ml-2">(c) 2025</span>
                  <span className="text-xs text-muted-foreground ml-2">All rights reserved.</span>
                </p>

                <p className="text-sm">
                  Loopi is an open-source project. Visit our GitHub repository at{" "}
                  <span className="text-primary font-medium">
                    https://github.com/Dyan-Dev/loopi
                  </span>{" "}
                  to contribute or report issues.
                </p>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="credentials">
            <CredentialsManager />
          </TabsContent>

          <TabsContent value="ai" className="space-y-6">
            <Card className="p-6">
              <h2 className="text-xl font-semibold mb-6 flex items-center">
                <Sparkles className="h-5 w-5 mr-2" />
                AI Configuration
              </h2>
              <div className="space-y-4">
                <div>
                  <Label className="text-base mb-2 block">Provider</Label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      ["openai", "anthropic", "ollama", "openrouter", "trustedrouter"] as const
                    ).map((p) => (
                      <Button
                        key={p}
                        variant={settings.aiProvider === p ? "default" : "outline"}
                        size="sm"
                        onClick={() => setSettings({ ...settings, aiProvider: p })}
                      >
                        {p === "openai"
                          ? "OpenAI"
                          : p === "anthropic"
                            ? "Anthropic"
                            : p === "ollama"
                              ? "Ollama"
                              : p === "openrouter"
                                ? "OpenRouter"
                                : "TrustedRouter"}
                      </Button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label htmlFor="aiModel" className="text-base mb-2 block">
                    Model
                  </Label>
                  {settings.aiProvider === "trustedrouter" ? (
                    <TrustedRouterModelPicker
                      id="aiModel"
                      value={settings.aiModel || ""}
                      baseUrl={settings.trustedrouterBaseUrl}
                      onChange={(aiModel) => setSettings({ ...settings, aiModel })}
                      placeholder={TRUSTEDROUTER_DEFAULT_MODEL}
                    />
                  ) : (
                    <Input
                      id="aiModel"
                      value={settings.aiModel || ""}
                      onChange={(e) => setSettings({ ...settings, aiModel: e.target.value })}
                      placeholder={
                        settings.aiProvider === "anthropic"
                          ? "claude-sonnet-4-5-20250929"
                          : settings.aiProvider === "ollama"
                            ? "mistral"
                            : settings.aiProvider === "openrouter"
                              ? "openrouter/auto"
                              : "gpt-4o-mini"
                      }
                    />
                  )}
                </div>

                {settings.aiProvider !== "ollama" && (
                  <>
                    <div>
                      <Label className="text-base mb-2 block">Credential</Label>
                      <select
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={settings.aiCredentialId || ""}
                        onChange={(e) => {
                          setSettings({
                            ...settings,
                            aiCredentialId: e.target.value || undefined,
                            ...(e.target.value ? { aiApiKey: undefined } : {}),
                          });
                        }}
                      >
                        <option value="">Enter key manually</option>
                        {credentials.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.type})
                          </option>
                        ))}
                      </select>
                    </div>

                    {!settings.aiCredentialId && (
                      <div>
                        <Label htmlFor="aiApiKey" className="text-base mb-2 block">
                          API Key
                        </Label>
                        <Input
                          id="aiApiKey"
                          type="password"
                          value={settings.aiApiKey || ""}
                          onChange={(e) => setSettings({ ...settings, aiApiKey: e.target.value })}
                          placeholder={
                            settings.aiProvider === "anthropic"
                              ? "sk-ant-..."
                              : settings.aiProvider === "openrouter"
                                ? "sk-or-..."
                                : settings.aiProvider === "trustedrouter"
                                  ? "sk-tr-..."
                                  : "sk-..."
                          }
                        />
                      </div>
                    )}
                  </>
                )}

                {settings.aiProvider === "ollama" && (
                  <div>
                    <Label htmlFor="ollamaBaseUrl" className="text-base mb-2 block">
                      Ollama Base URL
                    </Label>
                    <Input
                      id="ollamaBaseUrl"
                      value={settings.ollamaBaseUrl || ""}
                      onChange={(e) => setSettings({ ...settings, ollamaBaseUrl: e.target.value })}
                      placeholder="http://localhost:11434"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Leave empty to use the default (http://localhost:11434)
                    </p>
                  </div>
                )}

                {settings.aiProvider === "openrouter" && (
                  <div>
                    <Label htmlFor="openrouterBaseUrl" className="text-base mb-2 block">
                      OpenRouter Base URL
                    </Label>
                    <Input
                      id="openrouterBaseUrl"
                      value={settings.openrouterBaseUrl || ""}
                      onChange={(e) =>
                        setSettings({ ...settings, openrouterBaseUrl: e.target.value })
                      }
                      placeholder="https://openrouter.ai/api/v1"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Leave empty to use the default (https://openrouter.ai/api/v1)
                    </p>
                  </div>
                )}

                {settings.aiProvider === "trustedrouter" && (
                  <div>
                    <Label htmlFor="trustedrouterBaseUrl" className="text-base mb-2 block">
                      TrustedRouter Base URL
                    </Label>
                    <Input
                      id="trustedrouterBaseUrl"
                      value={settings.trustedrouterBaseUrl || ""}
                      onChange={(e) =>
                        setSettings({ ...settings, trustedrouterBaseUrl: e.target.value })
                      }
                      placeholder={TRUSTEDROUTER_DEFAULT_BASE_URL}
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      Leave empty to use the default ({TRUSTEDROUTER_DEFAULT_BASE_URL})
                    </p>
                  </div>
                )}
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
