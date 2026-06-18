'use client';

import React, { useState } from 'react';
import { Clock, Mail, MapPin, MessageSquare, Phone, Send } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { PublicFooter } from '@/components/public-footer';
import { PublicHeader } from '@/components/public-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import api from '@/lib/api';
import { appConfig } from '@/lib/config';

const contactMethods = [
  { icon: Mail, label: 'Email', value: appConfig.supportEmail, href: `mailto:${appConfig.supportEmail}` },
  { icon: Phone, label: 'Phone', value: appConfig.supportPhone, href: `tel:${appConfig.supportPhone.replace(/[^+\d]/g, '')}` },
  { icon: MapPin, label: 'Address', value: 'Mumbai, Maharashtra, India' },
  { icon: Clock, label: 'Business Hours', value: 'Mon-Sat, 9:00 AM - 6:00 PM IST' },
];

export default function ContactPage() {
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSending(true);
    const fd = new FormData(e.currentTarget);
    try {
      await api.post('/messages/contact', Object.fromEntries(fd));
      toast.success('Message sent. We will get back to you shortly.');
      e.currentTarget.reset();
    } catch {
      toast.error('Failed to send. Please try again later.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-muted">
      <Toaster position="top-right" />
      <PublicHeader />
      <section className="hero-panel py-12">
        <div className="page-shell text-center">
          <div className="w-12 h-12 bg-white/10 rounded-lg flex items-center justify-center mx-auto mb-4">
            <MessageSquare className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-3">Contact Us</h1>
          <p className="text-base text-white/80 max-w-2xl mx-auto">
            Need help with supplier discovery, registration, product inquiries, quotes, or your workspace? Send us the details.
          </p>
        </div>
      </section>
      <section className="section-compact">
        <div className="page-shell">
          <div className="grid lg:grid-cols-[1fr_22rem] gap-5">
            <div className="content-card p-5">
              <h2 className="text-xl font-bold text-text mb-4">Send us a message</h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input name="first_name" label="First Name" placeholder="First name" required />
                  <Input name="last_name" label="Last Name" placeholder="Last name" required />
                </div>
                <Input name="email" label="Email" type="email" placeholder="name@company.com" required leftIcon={<Mail className="w-4 h-4" />} />
                <Input name="subject" label="Subject" placeholder="How can we help you?" required />
                <Textarea name="message" label="Message" placeholder="Describe your query in detail..." showCount maxLength={2000} required />
                <Button type="submit" size="lg" isLoading={sending} leftIcon={<Send className="w-4 h-4" />}>
                  Send Message
                </Button>
              </form>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-3">
              {contactMethods.map((m) => (
                <div key={m.label} className="content-card p-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 bg-primary-50 rounded-md flex items-center justify-center shrink-0">
                      <m.icon className="w-4 h-4 text-primary-600" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text">{m.label}</p>
                      {m.href ? (
                        <a href={m.href} className="text-sm text-primary-600 hover:text-primary-700">{m.value}</a>
                      ) : (
                        <p className="text-sm text-text-muted">{m.value}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
