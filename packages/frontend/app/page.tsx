'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Shield, FileVideo, Award, CheckCircle, ArrowRight, Search } from 'lucide-react';

export default function Home() {
  return (
    <div className="flex-1 flex flex-col items-center">
      {/* Hero Section */}
      <section className="w-full min-h-[90vh] flex flex-col items-center justify-center px-4 relative overflow-hidden">
        {/* Animated Background Elements */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent-primary/20 rounded-full blur-[100px] animate-pulse-glow" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent-secondary/20 rounded-full blur-[100px] animate-pulse-glow" style={{ animationDelay: '1s' }} />
        
        <div className="relative z-10 max-w-4xl mx-auto text-center mt-[-10vh]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-card border-accent-primary/30 text-accent-primary text-sm font-semibold mb-8">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-accent-primary"></span>
              </span>
              Tuân thủ Luật Công chứng 2024
            </div>
            
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 text-text-primary">
              Decentralized Digital <br />
              <span className="gradient-text">Notarization</span>
            </h1>
            
            <p className="text-xl md:text-2xl text-text-secondary mb-10 max-w-2xl mx-auto font-medium">
              Hệ thống Công chứng Số Phi tập trung
            </p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/citizen/login" className="btn-primary text-lg px-8 py-4 w-full sm:w-auto flex items-center justify-center gap-2 group">
                Citizen Portal
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link href="/notary/dashboard" className="btn-secondary text-lg px-8 py-4 w-full sm:w-auto flex items-center justify-center gap-2">
                Notary Dashboard
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section className="w-full py-24 bg-primary-card/50 border-y border-border-default relative z-10">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <FeatureCard 
              icon={<Shield className="w-8 h-8 text-accent-primary" />}
              title="Zero-Knowledge Proof"
              description="Privacy-preserving age verification without revealing personal data."
            />
            <FeatureCard 
              icon={<FileVideo className="w-8 h-8 text-status-success" />}
              title="Video Notarization"
              description="Secure WebRTC video call with cryptographic session integrity."
            />
            <FeatureCard 
              icon={<Award className="w-8 h-8 text-accent-secondary" />}
              title="Soulbound Token"
              description="Non-transferable on-chain certificate as immutable proof."
            />
            <FeatureCard 
              icon={<CheckCircle className="w-8 h-8 text-status-warning" />}
              title="Instant Verification"
              description="Anyone can verify documents instantly via blockchain."
            />
          </div>
        </div>
      </section>

      {/* Verification Quick Search */}
      <section className="w-full py-24 relative z-10 flex flex-col items-center">
        <div className="glass-card p-10 rounded-2xl max-w-2xl w-full mx-4 text-center border-accent-primary/20 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-accent-primary/5 to-accent-secondary/5 z-0" />
          <div className="relative z-10">
            <h2 className="text-3xl font-bold mb-4 text-text-primary">Verify a Document</h2>
            <p className="text-text-secondary mb-8">Enter a Soulbound Token ID or Document Hash to verify its authenticity.</p>
            
            <div className="flex gap-2">
              <input 
                type="text" 
                placeholder="Enter Token ID or Hash (0x...)"
                className="flex-1 bg-primary-bg border border-border-default rounded-lg px-4 py-3 focus:outline-none focus:border-accent-primary focus:ring-1 focus:ring-accent-primary transition-all text-text-primary"
              />
              <Link href="/verify" className="btn-primary flex items-center justify-center px-6">
                <Search className="w-5 h-5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Tech Stack */}
        <div className="mt-20 flex gap-6 opacity-50 grayscale hover:grayscale-0 transition-all duration-500">
          <div className="font-bold text-xl tracking-wider">Next.js</div>
          <div className="font-bold text-xl tracking-wider">Solidity</div>
          <div className="font-bold text-xl tracking-wider">Circom</div>
          <div className="font-bold text-xl tracking-wider">NestJS</div>
        </div>
      </section>
    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode, title: string, description: string }) {
  return (
    <motion.div 
      whileHover={{ y: -5 }}
      className="glass-card p-8 rounded-2xl flex flex-col items-start gap-4 border border-border-default hover:border-accent-primary/50 transition-colors"
    >
      <div className="p-3 bg-primary-bg rounded-xl border border-border-default">
        {icon}
      </div>
      <h3 className="text-xl font-bold text-text-primary">{title}</h3>
      <p className="text-text-secondary leading-relaxed">{description}</p>
    </motion.div>
  );
}
