// AETHER — custom installer. Compiled with the Windows SDK csc that ships with
// the OS, so the build has no external toolchain or download dependency.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Program
{
    public const string Version = "1.0.1";
    public const string AppName = "AETHER";

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    [STAThread]
    static int Main(string[] args)
    {
        try { SetProcessDPIAware(); } catch { }

        bool uninstall = args.Length > 0 && string.Equals(args[0], "/uninstall", StringComparison.OrdinalIgnoreCase);
        bool setDefault = args.Length > 0 && string.Equals(args[0], "/set-default", StringComparison.OrdinalIgnoreCase);
        bool defaultStatus = args.Length > 0 && string.Equals(args[0], "/default-browser-status", StringComparison.OrdinalIgnoreCase);
        bool silent = Array.IndexOf(args, "/silent") >= 0;

        if (defaultStatus)
        {
            Console.WriteLine(Installer.IsDefaultBrowser() ? "1" : "0");
            return 0;
        }

        if (setDefault)
        {
            string exe = null;
            for (int i = 1; i < args.Length; i++)
            {
                if (args[i].StartsWith("/")) continue;
                exe = args[i];
                break;
            }
            return Installer.SetDefaultBrowserCommand(exe) ? 0 : 1;
        }

        if (uninstall)
        {
            string dir = null;
            for (int i = 1; i < args.Length; i++)
            {
                if (args[i].StartsWith("/")) continue;
                dir = args[i];
                break;
            }
            if (silent)
            {
                Installer.SilentUninstall(dir);
                return 0;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new UninstallForm(dir));
            return 0;
        }

        if (silent)
        {
            string dir = null;
            for (int i = 1; i < args.Length; i++)
            {
                if (args[i].StartsWith("/")) continue;
                dir = args[i];
                break;
            }
            bool shortcuts = Array.IndexOf(args, "/no-shortcuts") < 0;
            bool launch = Array.IndexOf(args, "/launch") >= 0;
            bool applyDefault = Array.IndexOf(args, "/no-default") < 0;
            return Installer.SilentInstall(dir, shortcuts, launch, applyDefault);
        }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new SetupForm());
        return 0;
    }
}

static class Ui
{
    public static readonly Color Bg = Color.FromArgb(10, 11, 10);
    public static readonly Color SidebarTop = Color.FromArgb(28, 29, 27);
    public static readonly Color SidebarBottom = Color.FromArgb(8, 9, 8);
    public static readonly Color Surface = Color.FromArgb(20, 21, 20);
    public static readonly Color SurfaceHover = Color.FromArgb(29, 30, 28);
    public static readonly Color Hairline = Color.FromArgb(48, 49, 46);
    public static readonly Color Text = Color.FromArgb(232, 231, 226);
    public static readonly Color Muted = Color.FromArgb(139, 140, 133);
    public static readonly Color Accent = Color.FromArgb(214, 207, 193);
    public static readonly Color AccentBright = Color.FromArgb(245, 243, 237);
    public static readonly Color Dark = Color.FromArgb(10, 11, 10);

    public static Font Font(float size, bool light = false, FontStyle style = FontStyle.Regular)
    {
        string family = light ? "Segoe UI Light" : "Segoe UI";
        return new Font(family, size, style, GraphicsUnit.Point);
    }

    public static Font Mono(float size)
    {
        return new Font("Consolas", size, FontStyle.Regular, GraphicsUnit.Point);
    }

    public static GraphicsPath RoundRect(RectangleF r, float radius)
    {
        GraphicsPath p = new GraphicsPath();
        float d = radius * 2;
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    public static void Spaced(Graphics g, string text, Font font, Brush brush, float x, float y, float spacing)
    {
        foreach (char ch in text)
        {
            string s = ch.ToString();
            g.DrawString(s, font, brush, x, y);
            x += g.MeasureString(s, font).Width + spacing;
        }
    }

    public static void Shield(Graphics g, float cx, float cy, float scale, Color color, bool filled)
    {
        GraphicsPath p = new GraphicsPath();
        p.AddLine(cx, cy - 33 * scale, cx + 27 * scale, cy - 23 * scale);
        p.AddBezier(
            new PointF(cx + 27 * scale, cy - 23 * scale),
            new PointF(cx + 27 * scale, cy + 6 * scale),
            new PointF(cx, cy + 34 * scale),
            new PointF(cx, cy + 34 * scale));
        p.AddBezier(
            new PointF(cx, cy + 34 * scale),
            new PointF(cx - 27 * scale, cy + 6 * scale),
            new PointF(cx - 27 * scale, cy - 23 * scale),
            new PointF(cx - 27 * scale, cy - 23 * scale));
        p.CloseFigure();

        if (filled)
        {
            using (SolidBrush b = new SolidBrush(color)) g.FillPath(b, p);
        }
        else
        {
            using (Pen pen = new Pen(color, 2f * scale)) g.DrawPath(pen, p);
        }

        // Four-point mark inside the shield.
        GraphicsPath star = new GraphicsPath();
        star.AddLine(cx, cy - 13 * scale, cx + 5 * scale, cy - 3 * scale);
        star.AddLine(cx + 5 * scale, cy - 3 * scale, cx + 16 * scale, cy);
        star.AddLine(cx + 16 * scale, cy, cx + 5 * scale, cy + 3 * scale);
        star.AddLine(cx + 5 * scale, cy + 3 * scale, cx, cy + 14 * scale);
        star.AddLine(cx, cy + 14 * scale, cx - 5 * scale, cy + 3 * scale);
        star.AddLine(cx - 5 * scale, cy + 3 * scale, cx - 16 * scale, cy);
        star.AddLine(cx - 16 * scale, cy, cx - 5 * scale, cy - 3 * scale);
        star.CloseFigure();
        using (SolidBrush sb = new SolidBrush(color)) g.FillPath(sb, star);
        p.Dispose();
        star.Dispose();
    }
}

// --------------------------------------------------------------------------
// Custom controls
// --------------------------------------------------------------------------

class Pill : Control
{
    bool hover;
    bool down;
    bool accent;

    public Pill(string text, bool primary)
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
        Text = text;
        accent = primary;
        Cursor = Cursors.Hand;
        Font = Ui.Font(10.5f);
        BackColor = Ui.Bg;
    }

    protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { hover = false; down = false; Invalidate(); base.OnMouseLeave(e); }
    protected override void OnMouseDown(MouseEventArgs e) { down = true; Invalidate(); base.OnMouseDown(e); }
    protected override void OnMouseUp(MouseEventArgs e) { down = false; Invalidate(); base.OnMouseUp(e); }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        RectangleF r = new RectangleF(0.5f, 0.5f, Width - 1, Height - 1);
        using (GraphicsPath path = Ui.RoundRect(r, Math.Min(Height / 2f, 12f)))
        {
            if (accent)
            {
                using (LinearGradientBrush brush = new LinearGradientBrush(r, Ui.AccentBright, Ui.Accent, LinearGradientMode.Horizontal))
                    g.FillPath(brush, path);
            }
            else if (hover)
            {
                using (SolidBrush brush = new SolidBrush(Ui.SurfaceHover)) g.FillPath(brush, path);
            }

            using (Pen pen = new Pen(accent ? Color.FromArgb(0, 0, 0, 0) : (hover ? Ui.Muted : Ui.Hairline)))
                g.DrawPath(pen, path);
        }

        Color fg = accent ? Ui.Dark : (hover ? Ui.Text : Ui.Muted);
        TextRenderer.DrawText(g, Text, Font, new Rectangle(0, 0, Width, Height), fg,
            TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
        if (down) { g.FillRectangle(new SolidBrush(Color.FromArgb(18, 0, 0, 0)), 0, 0, Width, Height); }
    }
}

class CheckLine : Control
{
    bool hover;
    bool value;

    public CheckLine(string caption, string hint, bool initial)
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
        Text = caption;
        Hint = hint;
        value = initial;
        Cursor = Cursors.Hand;
        BackColor = Ui.Bg;
    }

    public string Hint { get; set; }
    public bool Value
    {
        get { return value; }
        set { this.value = value; Invalidate(); }
    }

    protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { hover = false; Invalidate(); base.OnMouseLeave(e); }
    protected override void OnClick(EventArgs e) { value = !value; Invalidate(); base.OnClick(e); }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        int box = 17;
        int y = (Height - box) / 2;
        RectangleF r = new RectangleF(0, y, box, box);

        using (GraphicsPath path = Ui.RoundRect(r, 4))
        {
            if (value)
            {
                using (SolidBrush b = new SolidBrush(Ui.Accent)) g.FillPath(b, path);
            }
            else
            {
                using (SolidBrush b = new SolidBrush(hover ? Ui.SurfaceHover : Ui.Surface)) g.FillPath(b, path);
                using (Pen p = new Pen(hover ? Ui.Muted : Ui.Hairline)) g.DrawPath(p, path);
            }
        }

        if (value)
        {
            using (Pen p = new Pen(Ui.Dark, 1.8f))
            {
                g.DrawLine(p, 4f, y + 8.5f, 7f, y + 11.5f);
                g.DrawLine(p, 7f, y + 11.5f, 13f, y + 5.5f);
            }
        }

        using (Font f = Ui.Font(11f))
        using (SolidBrush fg = new SolidBrush(value || hover ? Ui.Text : Ui.Muted))
            g.DrawString(Text, f, fg, 26, y - 1);

        if (!string.IsNullOrEmpty(Hint))
        {
            using (Font hf = Ui.Font(9f))
            using (SolidBrush hb = new SolidBrush(Ui.Muted))
                g.DrawString(Hint, hf, hb, 26, y + 13);
        }
    }
}

class Meter : Control
{
    double value;

    public Meter()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
        BackColor = Ui.Bg;
    }

    public double Value
    {
        get { return value; }
        set { this.value = Math.Max(0, Math.Min(100, value)); Invalidate(); }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        RectangleF r = new RectangleF(0, (Height - 8) / 2f, Width, 8);
        using (GraphicsPath track = Ui.RoundRect(r, 4))
        using (SolidBrush tb = new SolidBrush(Ui.Surface))
        using (Pen tp = new Pen(Ui.Hairline))
        {
            g.FillPath(tb, track);
            g.DrawPath(tp, track);
        }

        float w = (float)(r.Width * value / 100.0);
        if (w > 1)
        {
            RectangleF fr = new RectangleF(r.X, r.Y, w, r.Height);
            using (GraphicsPath fill = Ui.RoundRect(fr, 4))
            using (LinearGradientBrush fb = new LinearGradientBrush(fr, Ui.Accent, Ui.AccentBright, LinearGradientMode.Horizontal))
            {
                g.FillPath(fb, fill);
            }
        }
    }
}

class Sidebar : Panel
{
    public Sidebar()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
        Dock = DockStyle.Left;
        Width = 270;
        BackColor = Ui.Bg;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        using (LinearGradientBrush b = new LinearGradientBrush(ClientRectangle, Ui.SidebarTop, Ui.SidebarBottom, LinearGradientMode.Vertical))
            g.FillRectangle(b, ClientRectangle);

        using (Pen p = new Pen(Color.FromArgb(255, 46, 47, 44))) g.DrawLine(p, Width - 1, 0, Width - 1, Height);

        Ui.Shield(g, 54, 74, 0.72f, Ui.Accent, false);

        using (Font word = Ui.Font(27f, true))
        using (SolidBrush fg = new SolidBrush(Ui.Text))
            Ui.Spaced(g, "AETHER", word, fg, 28, 128, 2.2f);

        using (Font sub = Ui.Font(8f))
        using (SolidBrush muted = new SolidBrush(Ui.Muted))
            Ui.Spaced(g, "CHROMIUM SHELL", sub, muted, 30, 168, 1.6f);

        using (Font line = Ui.Font(9.5f))
        using (SolidBrush muted = new SolidBrush(Ui.Muted))
        {
            g.DrawString("Aegis Shield", line, muted, 30, 216);
            g.DrawString("Attendent AI", line, muted, 30, 238);
            g.DrawString("Timezone + calendar", line, muted, 30, 260);
        }

        using (Pen p = new Pen(Ui.Hairline)) g.DrawLine(p, 30, Height - 96, Width - 30, Height - 96);

        using (Font meta = Ui.Font(8f))
        using (SolidBrush muted = new SolidBrush(Ui.Muted))
        {
            Ui.Spaced(g, "PERSONAL EDITION", meta, muted, 30, Height - 78, 1.4f);
            g.DrawString("v" + Program.Version + "  ·  Windows 11", meta, muted, 30, Height - 50);
        }

        using (SolidBrush dot = new SolidBrush(Ui.Accent)) g.FillEllipse(dot, 30, Height - 28, 5, 5);
        using (Font note = Ui.Font(8f))
        using (SolidBrush muted = new SolidBrush(Ui.Muted))
            g.DrawString("NO TELEMETRY · NO ACCOUNT", note, muted, 42, Height - 32);
    }
}

// --------------------------------------------------------------------------
// Setup wizard
// --------------------------------------------------------------------------

class SetupForm : Form
{
    Panel top;
    Panel pages;
    Panel welcome;
    Panel progress;
    Panel finish;
    TextBox location;
    CheckLine desktop;
    CheckLine startMenu;
    CheckLine defaultBrowser;
    CheckLine launchAfter;
    Pill installBtn;
    Pill cancelBtn;
    Pill launchBtn;
    Meter meter;
    Label status;
    Label percent;
    Label finishPath;
    Pill browse;

    Thread worker;
    volatile bool cancelled;

    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wp, IntPtr lp);

    public SetupForm()
    {
        Text = "AETHER Setup";
        ClientSize = new Size(870, 550);
        MinimumSize = new Size(870, 550);
        MaximizeBox = false;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Ui.Bg;
        ForeColor = Ui.Text;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F, 96F);

        Sidebar side = new Sidebar();
        Controls.Add(side);

        top = new Panel();
        top.Dock = DockStyle.Top;
        top.Height = 40;
        top.BackColor = Color.FromArgb(13, 14, 13);
        top.MouseDown += TopMouseDown;
        Controls.Add(top);

        using (Font titleFont = Ui.Font(9f))
        using (SolidBrush tb = new SolidBrush(Ui.Muted))
        {
            // The top bar paints its own label and chrome buttons.
        }
        top.Paint += TopPaint;

        Pill min = new Pill("—", false);
        min.BackColor = Color.FromArgb(13, 14, 13);
        min.SetBounds(ClientSize.Width - 72, 7, 26, 26);
        min.Click += (s, e) => WindowState = FormWindowState.Minimized;
        Pill close = new Pill("×", false);
        close.BackColor = Color.FromArgb(13, 14, 13);
        close.SetBounds(ClientSize.Width - 38, 7, 26, 26);
        close.Click += (s, e) => Close();
        top.Controls.Add(min);
        top.Controls.Add(close);

        pages = new Panel();
        pages.Dock = DockStyle.Fill;
        pages.BackColor = Ui.Bg;
        Controls.Add(pages);

        BuildWelcome();
        BuildProgress();
        BuildFinish();
        ShowPage(0);
    }

    void TopMouseDown(object sender, MouseEventArgs e)
    {
        if (e.Button == MouseButtons.Left)
        {
            ReleaseCapture();
            SendMessage(Handle, 0x00A1, new IntPtr(2), IntPtr.Zero);
        }
    }

    void TopPaint(object sender, PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        using (Font f = Ui.Font(9f))
        using (SolidBrush b = new SolidBrush(Ui.Muted))
            Ui.Spaced(g, "AETHER SETUP", f, b, 288, 13, 1.3f);
    }

    Label LabelAt(string text, float size, bool light, int x, int y, int w, int h, Color color)
    {
        Label l = new Label();
        l.Text = text;
        l.Font = Ui.Font(size, light);
        l.ForeColor = color;
        l.SetBounds(x, y, w, h);
        l.BackColor = Color.Transparent;
        return l;
    }

    void BuildWelcome()
    {
        welcome = new Panel();
        welcome.Dock = DockStyle.Fill;
        welcome.BackColor = Ui.Bg;

        welcome.Controls.Add(LabelAt("INSTALLATION // AETHER v" + Program.Version, 9f, false, 36, 24, 480, 20, Ui.Muted));
        welcome.Controls.Add(LabelAt("Install AETHER", 25f, true, 34, 48, 500, 44, Ui.Text));
        welcome.Controls.Add(LabelAt("A private Chromium shell with a built-in ad blocker, timezone clock and Attendent AI.\r\nInstalls per-user — no administrator rights, no telemetry, no online account.", 10.5f, false, 36, 98, 490, 48, Ui.Muted));

        welcome.Controls.Add(LabelAt("INSTALL LOCATION", 8.5f, false, 36, 154, 300, 18, Ui.Muted));

        Panel field = new Panel();
        field.SetBounds(36, 178, 500, 38);
        field.BackColor = Ui.Surface;
        location = new TextBox();
        location.Text = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Aether");
        location.BorderStyle = BorderStyle.None;
        location.BackColor = Ui.Surface;
        location.ForeColor = Ui.Text;
        location.Font = Ui.Mono(9.5f);
        location.SetBounds(12, 10, 370, 20);
        field.Controls.Add(location);
        browse = new Pill("Browse", false);
        browse.BackColor = Ui.Surface;
        browse.SetBounds(390, 3, 104, 32);
        browse.Click += BrowseClick;
        field.Controls.Add(browse);
        welcome.Controls.Add(field);

        desktop = new CheckLine("Desktop shortcut", "AETHER.lnk on the public desktop", true);
        desktop.SetBounds(36, 240, 500, 30);
        welcome.Controls.Add(desktop);

        startMenu = new CheckLine("Start Menu entry", "Pinned under Programs", true);
        startMenu.SetBounds(36, 278, 500, 30);
        welcome.Controls.Add(startMenu);

        defaultBrowser = new CheckLine("Default browser", "Open web links with AETHER", true);
        defaultBrowser.SetBounds(36, 316, 500, 30);
        welcome.Controls.Add(defaultBrowser);

        launchAfter = new CheckLine("Launch after install", "Open AETHER as soon as setup finishes", true);
        launchAfter.SetBounds(36, 354, 500, 30);
        welcome.Controls.Add(launchAfter);

        welcome.Controls.Add(LabelAt("Estimated download: none · Local payload · ~110 MB installed", 8.5f, false, 36, 392, 500, 18, Ui.Muted));

        Pill cancel = new Pill("Cancel", false);
        cancel.SetBounds(36, 452, 110, 36);
        cancel.Click += (s, e) => Close();
        welcome.Controls.Add(cancel);

        installBtn = new Pill("Install AETHER", true);
        installBtn.SetBounds(426, 452, 110, 36);
        installBtn.Click += InstallClick;
        welcome.Controls.Add(installBtn);
        pages.Controls.Add(welcome);
    }

    void BrowseClick(object sender, EventArgs e)
    {
        FolderBrowserDialog d = new FolderBrowserDialog();
        d.Description = "Choose the Aether install folder";
        d.SelectedPath = location.Text;
        if (d.ShowDialog(this) == DialogResult.OK) location.Text = d.SelectedPath;
    }

    void BuildProgress()
    {
        progress = new Panel();
        progress.Dock = DockStyle.Fill;
        progress.BackColor = Ui.Bg;

        progress.Controls.Add(LabelAt("INSTALLATION // IN PROGRESS", 9f, false, 36, 24, 480, 20, Ui.Muted));
        progress.Controls.Add(LabelAt("Installing AETHER", 25f, true, 34, 48, 500, 44, Ui.Text));
        status = LabelAt("Preparing local payload…", 11f, false, 36, 112, 500, 24, Ui.Muted);
        progress.Controls.Add(status);

        percent = LabelAt("0%", 34f, true, 34, 150, 300, 60, Ui.Text);
        percent.Font = Ui.Mono(34f);
        progress.Controls.Add(percent);

        meter = new Meter();
        meter.SetBounds(36, 232, 500, 10);
        progress.Controls.Add(meter);

        progress.Controls.Add(LabelAt("Chromium runtime is the large part. Keep this window open until it reaches 100%.", 9f, false, 36, 260, 500, 20, Ui.Muted));

        cancelBtn = new Pill("Cancel", false);
        cancelBtn.SetBounds(36, 452, 110, 36);
        cancelBtn.Click += CancelClick;
        progress.Controls.Add(cancelBtn);
        pages.Controls.Add(progress);
    }

    void BuildFinish()
    {
        finish = new Panel();
        finish.Dock = DockStyle.Fill;
        finish.BackColor = Ui.Bg;

        finish.Controls.Add(LabelAt("INSTALLATION // COMPLETE", 9f, false, 36, 24, 480, 20, Ui.Muted));
        finish.Controls.Add(LabelAt("Ready to browse.", 25f, true, 34, 48, 500, 44, Ui.Text));
        finish.Controls.Add(LabelAt("AETHER is installed to your user profile. No restart is required.", 10.5f, false, 36, 98, 500, 26, Ui.Muted));

        finish.Controls.Add(LabelAt("LOCATION", 8.5f, false, 36, 152, 300, 18, Ui.Muted));
        finishPath = LabelAt("", 10f, false, 36, 174, 500, 22, Ui.Text);
        finishPath.Font = Ui.Mono(10f);
        finish.Controls.Add(finishPath);

        finish.Controls.Add(LabelAt("COMPONENTS", 8.5f, false, 36, 216, 300, 18, Ui.Muted));
        finish.Controls.Add(LabelAt("Chromium shell · Aegis Shield · Attendent AI · Timezone + calendar", 10f, false, 36, 238, 500, 22, Ui.Text));

        Pill close = new Pill("Close", false);
        close.SetBounds(36, 452, 110, 36);
        close.Click += (s, e) => Close();
        finish.Controls.Add(close);

        launchBtn = new Pill("Launch AETHER", true);
        launchBtn.SetBounds(366, 452, 170, 36);
        launchBtn.Click += (s, e) => Installer.Launch(location.Text);
        finish.Controls.Add(launchBtn);
        pages.Controls.Add(finish);
    }

    void ShowPage(int index)
    {
        welcome.Visible = index == 0;
        progress.Visible = index == 1;
        finish.Visible = index == 2;
        installBtn.Enabled = index == 0;
    }

    void InstallClick(object sender, EventArgs e)
    {
        string dir = location.Text.Trim();
        if (dir.Length < 3)
        {
            MessageBox.Show(this, "Choose a valid install folder.", "AETHER Setup", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (File.Exists(dir))
        {
            MessageBox.Show(this, "That path is a file.", "AETHER Setup", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        cancelled = false;
        ShowPage(1);
        meter.Value = 0;
        percent.Text = "0%";

        bool shortcuts = desktop.Value || startMenu.Value;
        bool launch = launchAfter.Value;
        string target = dir;

        ThreadStart job = delegate
        {
            try
            {
                Installer.Install(target, desktop.Value, startMenu.Value, defaultBrowser.Value, false, delegate(int p, string s)
                {
                    BeginInvoke((MethodInvoker)delegate
                    {
                        meter.Value = p;
                        percent.Text = p + "%";
                        status.Text = s;
                    });
                }, delegate { return cancelled; });
                BeginInvoke((MethodInvoker)delegate
                {
                    finishPath.Text = target;
                    ShowPage(2);
                    if (launch) Installer.Launch(target);
                });
            }
            catch (OperationCanceledException)
            {
                BeginInvoke((MethodInvoker)delegate
                {
                    try { if (Directory.Exists(target)) Directory.Delete(target, true); } catch { }
                    ShowPage(0);
                    status.Text = "Installation cancelled.";
                });
            }
            catch (Exception ex)
            {
                BeginInvoke((MethodInvoker)delegate
                {
                    ShowPage(0);
                    MessageBox.Show(this, "Install failed: " + ex.Message, "AETHER Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
                });
            }
        };
        worker = new Thread(job);
        worker.IsBackground = true;
        worker.Start();
    }

    void CancelClick(object sender, EventArgs e)
    {
        cancelled = true;
        status.Text = "Cancelling…";
        cancelBtn.Enabled = false;
    }
}

// --------------------------------------------------------------------------
// Uninstall
// --------------------------------------------------------------------------

class UninstallForm : Form
{
    CheckLine data;
    CheckLine shortcuts;
    string installDir;

    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wp, IntPtr lp);

    public UninstallForm(string dir)
    {
        installDir = string.IsNullOrEmpty(dir) ? Installer.DefaultDir : dir;
        Text = "Remove AETHER";
        ClientSize = new Size(550, 330);
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Ui.Bg;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96F, 96F);

        Panel top = new Panel();
        top.Dock = DockStyle.Top;
        top.Height = 38;
        top.BackColor = Color.FromArgb(13, 14, 13);
        top.MouseDown += delegate(object s, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left) { ReleaseCapture(); SendMessage(Handle, 0x00A1, new IntPtr(2), IntPtr.Zero); }
        };
        Controls.Add(top);
        Pill close = new Pill("×", false);
        close.BackColor = Color.FromArgb(13, 14, 13);
        close.SetBounds(510, 6, 26, 26);
        close.Click += (s, e) => Close();
        top.Controls.Add(close);

        Label eyebrow = new Label();
        eyebrow.Text = "AETHER // UNINSTALL";
        eyebrow.Font = Ui.Font(8.5f);
        eyebrow.ForeColor = Ui.Muted;
        eyebrow.SetBounds(32, 58, 400, 20);
        eyebrow.BackColor = Color.Transparent;
        Controls.Add(eyebrow);

        Label title = new Label();
        title.Text = "Remove AETHER?";
        title.Font = Ui.Font(23f, true);
        title.ForeColor = Ui.Text;
        title.SetBounds(30, 78, 470, 40);
        title.BackColor = Color.Transparent;
        Controls.Add(title);

        Label path = new Label();
        path.Text = installDir;
        path.Font = Ui.Mono(9.5f);
        path.ForeColor = Ui.Muted;
        path.SetBounds(32, 124, 480, 22);
        path.BackColor = Color.Transparent;
        Controls.Add(path);

        shortcuts = new CheckLine("Remove shortcuts", "Desktop and Start Menu entries", true);
        shortcuts.SetBounds(32, 172, 480, 32);
        Controls.Add(shortcuts);

        data = new CheckLine("Remove browsing data", "History, passwords, shield stats and settings", false);
        data.SetBounds(32, 210, 480, 32);
        Controls.Add(data);

        Pill cancel = new Pill("Cancel", false);
        cancel.SetBounds(32, 274, 110, 36);
        cancel.Click += (s, e) => Close();
        Controls.Add(cancel);

        Pill remove = new Pill("Remove", true);
        remove.SetBounds(400, 274, 116, 36);
        remove.Click += RemoveClick;
        Controls.Add(remove);
    }

    void RemoveClick(object sender, EventArgs e)
    {
        try
        {
            if (shortcuts.Value) Installer.RemoveShortcuts();
            if (data.Value)
            {
                string appData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "aether-browser");
                if (Directory.Exists(appData)) Directory.Delete(appData, true);
            }
            Installer.ScheduleSelfRemoval(installDir);
            Close();
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "Uninstall failed: " + ex.Message, "AETHER", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

// --------------------------------------------------------------------------
// Install pipeline
// --------------------------------------------------------------------------

static class Installer
{
    public delegate void Progress(int percent, string status);
    public delegate bool CancelRequest();

    const string ResourceZip = "AetherInstaller.payload.zip";
    const string ResourceIco = "AetherInstaller.aether.ico";

    public static string DefaultDir
    {
        get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Aether"); }
    }

    static Assembly Self { get { return Assembly.GetExecutingAssembly(); } }

    static byte[] Resource(string name)
    {
        using (Stream s = Self.GetManifestResourceStream(name))
        {
            if (s == null) throw new InvalidDataException("Missing embedded resource: " + name);
            byte[] b = new byte[s.Length];
            int read = 0;
            while (read < b.Length)
            {
                int n = s.Read(b, read, b.Length - read);
                if (n == 0) break;
                read += n;
            }
            return b;
        }
    }

    public static void Install(string dir, bool desktop, bool startMenu, bool setDefault, bool noShortcuts, Progress report, CancelRequest cancelled)
    {
        if (cancelled != null && cancelled()) throw new OperationCanceledException();

        long total = 0;
        byte[] payload = Resource(ResourceZip);
        using (MemoryStream ms = new MemoryStream(payload))
        using (ZipArchive zip = new ZipArchive(ms, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry entry in zip.Entries) total += entry.Length;
        }

        Directory.CreateDirectory(dir);
        long done = 0;
        int lastPercent = -1;

        using (MemoryStream ms = new MemoryStream(payload))
        using (ZipArchive zip = new ZipArchive(ms, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry entry in zip.Entries)
            {
                if (cancelled != null && cancelled()) throw new OperationCanceledException();

                string name = entry.FullName.Replace('/', '\\');
                string target = Path.Combine(dir, name.Replace("..\\", ""));
                string parent = Path.GetDirectoryName(target);
                if (!string.IsNullOrEmpty(parent) && !Directory.Exists(parent)) Directory.CreateDirectory(parent);

                if (!name.EndsWith("\\") && entry.Name.Length > 0)
                {
                    using (Stream input = entry.Open())
                    using (FileStream output = File.Create(target))
                        input.CopyTo(output, 128 * 1024);
                }

                done += entry.Length;
                int pct = total > 0 ? (int)(done * 100 / total) : 0;
                if (pct != lastPercent)
                {
                    lastPercent = pct;
                    if (report != null) report(pct, StatusFor(name));
                }
            }
        }

        if (cancelled != null && cancelled()) throw new OperationCanceledException();
        if (report != null) report(99, "Registering Aether.exe…");

        string electronExe = Path.Combine(dir, "electron.exe");
        string appExe = Path.Combine(dir, "Aether.exe");
        if (File.Exists(electronExe)) File.Move(electronExe, appExe);

        File.WriteAllBytes(Path.Combine(dir, "Aether.ico"), Resource(ResourceIco));
        File.Copy(Application.ExecutablePath, Path.Combine(dir, "Uninstall.exe"), true);

        RegisterUninstall(dir, appExe);
        if (setDefault)
        {
            if (report != null) report(99, "Setting Aether as default browser…");
            SetDefaultBrowser(appExe, Path.Combine(dir, "Aether.ico"));
        }

        if (!noShortcuts)
        {
            if (desktop) CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "AETHER.lnk"), appExe, dir);
            if (startMenu)
            {
                string menu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Microsoft", "Windows", "Start Menu", "Programs");
                CreateShortcut(Path.Combine(menu, "AETHER.lnk"), appExe, dir);
            }
        }

        if (report != null) report(100, "Installation complete.");
    }

    static string StatusFor(string name)
    {
        if (name.StartsWith("resources\\app\\")) return "Installing Aether shell and Aegis Shield…";
        if (name.StartsWith("locales\\")) return "Installing language resources…";
        if (name.StartsWith("resources\\")) return "Installing Chromium resources…";
        if (name.EndsWith(".dll")) return "Installing Chromium runtime…";
        return "Extracting payload…";
    }

    public static int SilentInstall(string dir, bool shortcuts, bool launch, bool setDefault)
    {
        string target = string.IsNullOrEmpty(dir) ? DefaultDir : dir;
        string status = Path.Combine(target, "install-status.txt");
        try
        {
            Install(target, shortcuts, shortcuts, setDefault, false, delegate(int p, string s)
            {
                if (p % 20 == 0) File.WriteAllText(status, "installing " + p + "% " + s);
            }, null);
            File.WriteAllText(status, "OK " + target);
            if (launch) Launch(target);
            return 0;
        }
        catch (Exception ex)
        {
            try
            {
                Directory.CreateDirectory(target);
                File.WriteAllText(status, "FAIL " + ex);
            }
            catch { }
            return 1;
        }
    }

    public static void SilentUninstall(string dir)
    {
        string target = string.IsNullOrEmpty(dir) ? DefaultDir : dir;
        RemoveShortcuts();
        RemoveRegistry();
        if (Directory.Exists(target)) ScheduleSelfRemoval(target);
    }

    static void RegisterUninstall(string dir, string exe)
    {
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Aether"))
        {
            key.SetValue("DisplayName", "AETHER");
            key.SetValue("DisplayVersion", Program.Version);
            key.SetValue("Publisher", "Aether");
            key.SetValue("DisplayIcon", Path.Combine(dir, "Aether.ico"));
            key.SetValue("InstallLocation", dir);
            key.SetValue("UninstallString", "\"" + Path.Combine(dir, "Uninstall.exe") + "\" /uninstall");
            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            key.SetValue("EstimatedSize", 120000, RegistryValueKind.DWord);
        }
    }

    const string BrowserProgId = "AetherHTML";
    const string ClassicUserChoiceGuid = "User Choice set via Windows User Experience {D18B6DD5-6124-4341-9318-804003BAFA0B}";
    const string LatestSalt3822 = "Copyright (C) Microsoft. All rights reserved {3822B7CA-C2F4-4889-B8CC-4CE39A8FB81C}";
    const string LatestSaltD185 = "Copyright (C) Microsoft. All rights reserved {D185E0A1-E265-4724-AA21-3A17B038D72E}";
    const string LatestSalt97B6 = "Copyright (C) Microsoft. All rights reserved {97B6BCF4-C367-4577-95BE-73BD3053A5E0}";
    const string LatestHashResource = "AetherInstaller.uclhash.exe";

    [DllImport("advapi32.dll", CharSet = CharSet.Auto)]
    static extern int RegQueryInfoKey(
        Microsoft.Win32.SafeHandles.SafeRegistryHandle hKey,
        StringBuilder lpClass,
        ref uint lpcbClass,
        uint lpReserved,
        out uint lpcSubKeys,
        out uint lpcbMaxSubKeyLen,
        out uint lpcbMaxClassLen,
        out uint lpcValues,
        out uint lpcbMaxValueNameLen,
        out uint lpcbMaxValueLen,
        out uint lpcbSecurityDescriptor,
        out System.Runtime.InteropServices.ComTypes.FILETIME lpftLastWriteTime);

    public static bool IsDefaultBrowser()
    {
        bool http = ReadEffectiveChoice(@"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http") == BrowserProgId;
        bool https = ReadEffectiveChoice(@"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https") == BrowserProgId;
        return http && https;
    }

    static string ReadEffectiveChoice(string basePath)
    {
        // Windows 11 stores the signed choice in UserChoiceLatest; older builds
        // keep it directly on UserChoice. Signature verification is performed by
        // Windows itself when the Settings app writes these values.
        return ReadChoiceProgId(basePath + @"\UserChoiceLatest") ?? ReadChoiceProgId(basePath + @"\UserChoice");
    }

    static string ReadChoiceProgId(string path)
    {
        try
        {
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(path))
            {
                if (key == null) return null;
                string direct = key.GetValue("ProgId") as string;
                if (!string.IsNullOrEmpty(direct)) return direct;
                using (RegistryKey nested = key.OpenSubKey("ProgId"))
                    return nested == null ? null : nested.GetValue("ProgId") as string;
            }
        }
        catch { return null; }
    }

    public static bool SetDefaultBrowserCommand(string exe)
    {
        try
        {
            if (string.IsNullOrEmpty(exe) || !File.Exists(exe))
                exe = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "Aether.exe");
            if (!File.Exists(exe)) return false;
            string icon = Path.Combine(Path.GetDirectoryName(exe), "Aether.ico");
            SetDefaultBrowser(exe, icon);
            return true;
        }
        catch { return false; }
    }

    public static void SetDefaultBrowser(string exe, string icon)
    {
        RegisterBrowserProgId(exe, icon);
        RegisterBrowserApplication(exe, icon);

        // Windows 8+ blocks programmatic writes to UserChoice. Open the registered
        // app's default-apps page so Windows performs the signed association write.
        try
        {
            Process.Start(new ProcessStartInfo("ms-settings:defaultapps?registeredAppUser=Aether")
            {
                UseShellExecute = true,
            });
        }
        catch { }
    }

    static void RegisterBrowserProgId(string exe, string icon)
    {
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\Classes\" + BrowserProgId))
        {
            key.SetValue(null, "AETHER HTML Document");
            key.SetValue("URL Protocol", "");
            key.SetValue("FriendlyTypeName", "AETHER HTML Document");
            if (File.Exists(icon)) key.SetValue("DefaultIcon", "\"" + icon + "\",0");
            using (RegistryKey command = key.CreateSubKey(@"shell\open\command"))
                command.SetValue(null, "\"" + exe + "\" \"%1\"");
            using (RegistryKey verb = key.CreateSubKey(@"shell\open\verb"))
                verb.SetValue(null, "open");
        }
    }

    static void RegisterBrowserApplication(string exe, string icon)
    {
        using (RegistryKey app = Registry.CurrentUser.CreateSubKey(@"Software\Aether\Capabilities"))
        {
            app.SetValue("ApplicationName", "AETHER");
            app.SetValue("ApplicationDescription", "AETHER — fast, private Chromium browser");
            if (File.Exists(icon)) app.SetValue("ApplicationIcon", icon + ",0");
            using (RegistryKey files = app.CreateSubKey("FileAssociations"))
            {
                files.SetValue(".html", BrowserProgId);
                files.SetValue(".htm", BrowserProgId);
                files.SetValue(".shtml", BrowserProgId);
            }
            using (RegistryKey urls = app.CreateSubKey("URLAssociations"))
            {
                urls.SetValue("http", BrowserProgId);
                urls.SetValue("https", BrowserProgId);
            }
        }

        using (RegistryKey reg = Registry.CurrentUser.CreateSubKey(@"Software\RegisteredApplications"))
            reg.SetValue("Aether", @"Software\Aether\Capabilities");

        using (RegistryKey start = Registry.CurrentUser.CreateSubKey(@"Software\Clients\StartMenuInternet\Aether"))
        {
            start.SetValue(null, "AETHER Browser");
            using (RegistryKey command = start.CreateSubKey(@"shell\open\command"))
                command.SetValue(null, "\"" + exe + "\"");
        }

        using (RegistryKey appPaths = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\App Paths\Aether.exe"))
        {
            appPaths.SetValue(null, exe);
            appPaths.SetValue("Path", Path.GetDirectoryName(exe));
        }
    }

    static void SetClassicChoice(string basePath, string assoc, string sid)
    {
        string path = basePath + @"\UserChoice";
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(path, true))
        {
            key.DeleteValue("Hash", false);
            string writeTime = GetKeyWriteTime(key, true);
            string input = (assoc + sid + BrowserProgId + writeTime + ClassicUserChoiceGuid).ToLowerInvariant();
            string hash = ClassicUserChoiceHash.Compute(input);
            key.SetValue("ProgId", BrowserProgId, RegistryValueKind.String);
            key.SetValue("Hash", hash, RegistryValueKind.String);
        }
    }

    static void SetLatestChoice(string basePath, string assoc, string sid)
    {
        string path = basePath + @"\UserChoiceLatest";
        string canonical;
        using (RegistryKey latest = Registry.CurrentUser.CreateSubKey(path, true))
        using (RegistryKey prog = latest.CreateSubKey("ProgId", true))
        {
            prog.SetValue("ProgId", BrowserProgId, RegistryValueKind.String);
            latest.SetValue("ProgId", BrowserProgId, RegistryValueKind.String);
            canonical = BuildLatestCanonical(latest, prog, assoc, sid);
        }

        string hash = ComputeLatestHash(canonical);
        if (string.IsNullOrEmpty(hash)) return;
        using (RegistryKey latest = Registry.CurrentUser.CreateSubKey(path, true))
            latest.SetValue("Hash", hash, RegistryValueKind.String);
    }

    static string BuildLatestCanonical(RegistryKey latest, RegistryKey prog, string assoc, string sid)
    {
        string machineId = "";
        using (RegistryKey key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\SQMClient"))
        {
            if (key != null) machineId = key.GetValue("MachineID") as string ?? "";
        }
        machineId = machineId.Trim().Trim('{', '}');
        int modClass = string.IsNullOrEmpty(machineId) ? 0 : (machineId[machineId.Length - 1] - '0') % 3;
        string salt = modClass == 0 ? LatestSalt3822 : (modClass == 1 ? LatestSaltD185 : LatestSalt97B6);
        string timestamp = GetKeyWriteTime(prog, false);
        if (string.IsNullOrEmpty(timestamp)) timestamp = GetKeyWriteTime(latest, false);

        if (modClass == 0)
            return salt + assoc + timestamp + machineId + BrowserProgId + sid;
        if (modClass == 1)
            return salt + timestamp + assoc + sid + machineId + BrowserProgId;
        return sid + timestamp + salt + assoc + machineId + BrowserProgId;
    }

    static string GetKeyWriteTime(RegistryKey key, bool truncateToMinute)
    {
        uint classLen = 0, subKeys, maxSubKey, maxClass, values, maxValueName, maxValueLen, security;
        System.Runtime.InteropServices.ComTypes.FILETIME ft;
        int rc = RegQueryInfoKey(key.Handle, null, ref classLen, 0, out subKeys, out maxSubKey, out maxClass,
            out values, out maxValueName, out maxValueLen, out security, out ft);
        if (rc != 0) return null;
        long ticks = ((long)ft.dwHighDateTime << 32) | (uint)ft.dwLowDateTime;
        DateTime time = DateTime.FromFileTime(ticks);
        DateTime normalized = truncateToMinute
            ? new DateTime(time.Year, time.Month, time.Day, time.Hour, time.Minute, 0, time.Kind)
            : new DateTime(time.Year, time.Month, time.Day, time.Hour, time.Minute, time.Second, time.Kind);
        long value = normalized.ToFileTime();
        return string.Format("{0:x8}{1:x8}", (uint)(value >> 32), (uint)(value & 0xffffffffL));
    }

    static string ComputeLatestHash(string canonical)
    {
        try
        {
            string helper = Path.Combine(Path.GetTempPath(), "aether-uclhash-" + Guid.NewGuid().ToString("N") + ".exe");
            File.WriteAllBytes(helper, Resource(LatestHashResource));
            ProcessStartInfo psi = new ProcessStartInfo(helper, "-debug \"" + canonical.Replace("\"", "\\\"") + "\"");
            psi.UseShellExecute = false;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.CreateNoWindow = true;
            using (Process process = Process.Start(psi))
            {
                string output = process.StandardOutput.ReadToEnd();
                process.WaitForExit(5000);
                try { File.Delete(helper); } catch { }
                foreach (string line in output.Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
                {
                    if (line.StartsWith("hash:", StringComparison.OrdinalIgnoreCase))
                        return line.Substring(5).Trim();
                }
            }
        }
        catch { }
        return null;
    }

    static class ClassicUserChoiceHash
    {
        public static string Compute(string input)
        {
            byte[] text = Encoding.Unicode.GetBytes(input);
            byte[] data = new byte[text.Length + 2];
            Array.Copy(text, data, text.Length);
            byte[] md5 = MD5.Create().ComputeHash(data);
            int size = (data.Length >> 2) - ((data.Length >> 2) & 1);
            uint[] w = WordSwap(data, size, md5);
            uint[] r = Reversible(data, size, md5);
            long value = ((long)(w[1] ^ r[1]) << 32) | (uint)(w[0] ^ r[0]);
            return Convert.ToBase64String(BitConverter.GetBytes(value));
        }

        static uint[] WordSwap(byte[] a, int sz, byte[] md5)
        {
            unchecked
            {
                uint o1 = 0, o2 = 0;
                int ta = 0, ts = sz;
                int ti = ((sz - 2) >> 1) + 1;
                uint c0 = (BitConverter.ToUInt32(md5, 0) | 1) + 0x69FB0000;
                uint c1 = (BitConverter.ToUInt32(md5, 4) | 1) + 0x13DB0000;
                for (uint i = (uint)ti; i > 0; i--)
                {
                    uint n = BitConverter.ToUInt32(a, ta) + o1;
                    ta += 8; ts -= 2;
                    uint v1 = 0x79F8A395 * (n * c0 - 0x10FA9605 * (n >> 16)) + 0x689B6B9F * ((n * c0 - 0x10FA9605 * (n >> 16)) >> 16);
                    uint v2 = 0xEA970001 * v1 - 0x3C101569 * (v1 >> 16);
                    uint v3 = BitConverter.ToUInt32(a, ta - 4) + v2;
                    uint v4 = v3 * c1 - 0x3CE8EC25 * (v3 >> 16);
                    uint v5 = 0x59C3AF2D * v4 - 0x2232E0F1 * (v4 >> 16);
                    o1 = 0x1EC90001 * v5 + 0x35BD1EC9 * (v5 >> 16);
                    o2 += o1 + v2;
                }
                if (ts == 1)
                {
                    uint n = BitConverter.ToUInt32(a, ta) + o1;
                    uint v1 = n * c0 - 0x10FA9605 * (n >> 16);
                    uint x = 0x79F8A395 * v1 + 0x689B6B9F * (v1 >> 16);
                    uint v2 = 0xEA970001 * x - 0x3C101569 * (x >> 16);
                    uint v3 = v2 * c1 - 0x3CE8EC25 * (v2 >> 16);
                    uint v4 = 0x59C3AF2D * v3 - 0x2232E0F1 * (v3 >> 16);
                    o1 = 0x1EC90001 * v4 + 0x35BD1EC9 * (v4 >> 16);
                    o2 += o1 + v2;
                }
                return new uint[] { o1, o2 };
            }
        }

        static uint[] Reversible(byte[] a, int sz, byte[] md5)
        {
            unchecked
            {
                uint o1 = 0, o2 = 0;
                int ta = 0, ts = sz;
                int ti = ((sz - 2) >> 1) + 1;
                uint c0 = BitConverter.ToUInt32(md5, 0) | 1;
                uint c1 = BitConverter.ToUInt32(md5, 4) | 1;
                for (uint i = (uint)ti; i > 0; i--)
                {
                    uint n = (BitConverter.ToUInt32(a, ta) + o1) * c0;
                    n = 0xB1110000 * n - 0x30674EEF * (n >> 16);
                    ta += 8; ts -= 2;
                    uint v1 = 0x5B9F0000 * n - 0x78F7A461 * (n >> 16);
                    uint v2 = 0x1D830000 * (0x12CEB96D * (v1 >> 16) - 0x46930000 * v1) +
                              0x257E1D83 * ((0x12CEB96D * (v1 >> 16) - 0x46930000 * v1) >> 16);
                    uint v3 = BitConverter.ToUInt32(a, ta - 4) + v2;
                    uint v4 = 0x16F50000 * c1 * v3 - 0x5D8BE90B * ((c1 * v3) >> 16);
                    uint v5 = 0x2B890000 * (0x96FF0000 * v4 - 0x2C7C6901 * (v4 >> 16)) +
                              0x7C932B89 * ((0x96FF0000 * v4 - 0x2C7C6901 * (v4 >> 16)) >> 16);
                    o1 = 0x9F690000 * v5 - 0x405B6097 * (v5 >> 16);
                    o2 += o1 + v2;
                }
                if (ts == 1)
                {
                    uint n = BitConverter.ToUInt32(a, ta) + o1;
                    uint v1 = 0xB1110000 * c0 * n - 0x30674EEF * ((c0 * n) >> 16);
                    uint v2 = 0x5B9F0000 * v1 - 0x78F7A461 * (v1 >> 16);
                    uint v3 = 0x1D830000 * (0x12CEB96D * (v2 >> 16) - 0x46930000 * v2) +
                              0x257E1D83 * ((0x12CEB96D * (v2 >> 16) - 0x46930000 * v2) >> 16);
                    uint v4 = 0x16F50000 * c1 * v3 - 0x5D8BE90B * ((c1 * v3) >> 16);
                    uint v5 = 0x96FF0000 * v4 - 0x2C7C6901 * (v4 >> 16);
                    uint x = 0x2B890000 * v5 + 0x7C932B89 * (v5 >> 16);
                    o1 = 0x9F690000 * x - 0x405B6097 * (x >> 16);
                    o2 += o1 + v2;
                }
                return new uint[] { o1, o2 };
            }
        }
    }

    static void RemoveRegistry()
    {
        try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Aether", false); }
        catch { }
    }

    static void CreateShortcut(string path, string exe, string workingDir)
    {
        try
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            object shell = Activator.CreateInstance(shellType);
            object link = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
            Type linkType = link.GetType();
            linkType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[] { exe });
            linkType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[] { workingDir });
            linkType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, link, new object[] { Path.Combine(workingDir, "Aether.ico") + ",0" });
            linkType.InvokeMember("Description", BindingFlags.SetProperty, null, link, new object[] { "AETHER browser" });
            linkType.InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
        }
        catch { }
    }

    public static void RemoveShortcuts()
    {
        try
        {
            string desktop = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "AETHER.lnk");
            if (File.Exists(desktop)) File.Delete(desktop);
            string menu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Microsoft", "Windows", "Start Menu", "Programs", "AETHER.lnk");
            if (File.Exists(menu)) File.Delete(menu);
        }
        catch { }
    }

    public static void Launch(string dir)
    {
        string exe = Path.Combine(dir, "Aether.exe");
        if (!File.Exists(exe)) return;
        ProcessStartInfo psi = new ProcessStartInfo(exe);
        psi.WorkingDirectory = dir;
        psi.UseShellExecute = true;
        Process.Start(psi);
    }

    public static void ScheduleSelfRemoval(string dir)
    {
        RemoveRegistry();
        string self = Application.ExecutablePath;
        try
        {
            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = "cmd.exe";
            psi.Arguments = "/c ping -n 3 127.0.0.1 >nul & del /f /q \"" + self + "\" & rmdir /s /q \"" + dir + "\"";
            psi.WorkingDirectory = Path.GetTempPath();
            psi.CreateNoWindow = true;
            psi.UseShellExecute = false;
            psi.WindowStyle = ProcessWindowStyle.Hidden;
            Process.Start(psi);
        }
        catch { }
    }
}
