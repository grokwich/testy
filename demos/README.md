# Testy Demos

This directory contains standalone demonstrations of Testy functionality in various project configurations and use cases.

## 📦 Package Manager Convention

**Demos use npm exclusively** for an authentic user experience, while the main project uses pnpm with workspaces.

### Why npm for demos?

- **Authentic experience** - Matches how real users consume Testy
- **Standalone projects** - Each demo is independent and self-contained
- **Documentation clarity** - Consistent commands across all demo READMEs
- **Universal compatibility** - Works everywhere npm works

### Development Setup

Each demo uses `"file:.."` dependencies to link to local packages during development:

```json
{
  "dependencies": {
    "@cmdr-dev/testy": "file:../packages/testy"
  },
  "devDependencies": {
    "@cmdr-dev/testy-babel-plugin": "file:../packages/babel-plugin"
  }
}
```

This creates symbolic links in `node_modules/` that point to the actual packages, giving us:

✅ **Live development** - Changes in packages reflect immediately  
✅ **Authentic resolution** - Packages resolve by name, not file paths  
✅ **Zero configuration** - Simple `npm install` sets everything up  

## 🗂 Available Demos

### [feature-showcase/](./feature-showcase/)
Comprehensive demonstration of Testy capabilities, patterns, and Design by Contract principles using TypeScript + Babel plugin transformation.

**Focus**: Feature capabilities and usage patterns  
**Setup**: TypeScript/ESM + Babel + Testy Plugin  
**Scenario**: E-commerce order processing system  

### Coming Soon

- **setup-typescript-cjs/** - TypeScript CommonJS + Babel
- **setup-plain-js/** - Plain JavaScript + CLI transformation  
- **setup-vite/** - Vite integration with Babel plugin
- **setup-cloudflare/** - Cloudflare Worker environment

## 🚀 Quick Start (Any Demo)

```bash
# Navigate to any demo directory
cd demos/feature-showcase

# Install dependencies
npm install

# Run the demo
npm run dev
```

## 🔄 Development Workflow

When working on Testy packages that affect demos:

1. **Make changes** in `packages/` 
2. **Changes are immediately available** in demos (via symlinks)
3. **Test in demos** using `npm run dev` or `npm run build`
4. **No additional linking needed** - `file:` references handle it

## 📋 Demo Standards

All demos follow these conventions:

### Package Manager
- ✅ Use **npm** for all commands
- ✅ Include `npm install` in README quick start
- ❌ Don't reference pnpm in demo documentation

### Dependencies
- ✅ Use `"file:../packages/package-name"` for local packages
- ✅ Use standard npm versions for external packages
- ✅ Include TypeScript, Babel, etc. as appropriate for the demo

### Configuration
- ✅ Standalone `tsconfig.json` (no `extends`)
- ✅ Standalone `babel.config.js` using package names
- ❌ Don't extend monorepo configurations

### Documentation
- ✅ Clear, standalone README per demo
- ✅ Working examples and code snippets
- ✅ Installation and usage instructions

## 🎯 Demo Goals

Each demo should answer specific questions:

1. **How do I set up Testy** in this environment?
2. **What does the configuration look like?**
3. **How do I write effective assertions?**
4. **What do failures look like?**
5. **How does this integrate** with my build process?

---

*For main project development using pnpm, see the root [README.md](../README.md)*
