import { useState, useEffect, useCallback } from 'react';
import { db, COLLECTIONS } from '@/lib/firebase';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { UserProfile } from '@/types';

export function useProfiles() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    // Clear any cached profile data on mount
    const cacheKeys = Object.keys(localStorage).filter(key => 
      key.startsWith('profile_cache_') || key.startsWith('profiles_cache')
    );
    cacheKeys.forEach(key => localStorage.removeItem(key));

    setLoading(true);
    console.log('Starting profile fetch...');

    // Use createdAt for ordering since all profiles have this field
    // Remove any potential limits and get all profiles
    const q = query(
      collection(db, COLLECTIONS.USERS), 
      orderBy('createdAt', 'desc')
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      try {
        const profilesData: UserProfile[] = [];
        
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          
          // Ensure we have required fields, exclude admin and blocked accounts
          if (data.name && data.email && !data.isAdmin && !data.isBlocked) {
            profilesData.push({
              id: docSnap.id,
              uid: docSnap.id,
              ...data,
              createdAt: data.createdAt?.toDate?.() || new Date(),
              updatedAt: data.updatedAt?.toDate?.() || data.createdAt?.toDate?.() || new Date(),
              skills: data.skills || [],
              interests: data.interests || [],
            } as UserProfile);
          }
        });
        
        setProfiles(profilesData);
        setLoading(false);
        
        // Cache profiles for 2 minutes only
        const cacheData = {
          profiles: profilesData,
          timestamp: Date.now()
        };
        localStorage.setItem('profiles_cache', JSON.stringify(cacheData));
      } catch (error) {
        console.error('Error processing profiles:', error);
        setProfiles([]);
        setLoading(false);
      }
    }, (error) => {
      console.error('Error loading profiles:', error);
      setProfiles([]);
      setLoading(false);
    });

    // Timeout: stop spinner but keep empty array — UI shows "loading" state gracefully
    const timeoutId = setTimeout(() => {
      console.warn('Profile loading timeout - setting loading to false');
      setLoading(false);
      // Don't clear profiles — keep whatever partial data arrived
    }, 15000); // 15s before giving up

    return () => {
      clearTimeout(timeoutId);
      unsubscribe();
    };
  }, [refreshTrigger]); // Re-run when refreshTrigger changes

  const getProfileById = useCallback((userId: string) => {
    const profile = profiles.find(p => p.id === userId || p.uid === userId);
    
    // If profile not found in current list, try to get from cache but mark as potentially stale
    if (!profile) {
      try {
        const cached = localStorage.getItem(`profile_cache_${userId}`);
        if (cached) {
          const cachedProfile = JSON.parse(cached);
          const cacheAge = Date.now() - (cachedProfile.cacheTime || 0);
          
          // Only use cache if less than 1 minute old
          if (cacheAge < 60000) {
            return cachedProfile;
          } else {
            localStorage.removeItem(`profile_cache_${userId}`);
          }
        }
      } catch (error) {
        console.error('Error reading cached profile:', error);
      }
    }
    
    return profile;
  }, [profiles]);

  const refreshProfiles = useCallback(() => {
    // Clear cache and force refresh by updating the trigger
    const cacheKeys = Object.keys(localStorage).filter(key => 
      key.startsWith('profile_cache_') || key.startsWith('profiles_cache')
    );
    cacheKeys.forEach(key => localStorage.removeItem(key));
    
    setRefreshTrigger(prev => prev + 1);
  }, []);

  const searchByName = useCallback((searchTerm: string) => {
    const term = searchTerm.toLowerCase();
    return profiles.filter(p => 
      p.name?.toLowerCase().includes(term) ||
      p.bio?.toLowerCase().includes(term)
    );
  }, [profiles]);

  const filterBySkills = useCallback((skills: string[]) => {
    if (skills.length === 0) return profiles;
    return profiles.filter(p => 
      p.skills?.some(skill => skills.includes(skill))
    );
  }, [profiles]);

  const filterByLocation = useCallback((location: string) => {
    return profiles.filter(p => p.location === location);
  }, [profiles]);

  const filterByAvailability = useCallback((availability: 'online' | 'in-person' | 'both') => {
    return profiles.filter(p => 
      p.availableFor === availability || p.availableFor === 'both'
    );
  }, [profiles]);

  const filterByCollege = useCallback((college: string) => {
    return profiles.filter(p => p.college === college);
  }, [profiles]);

  const advancedSearch = useCallback((filters: {
    name?: string;
    skills?: string[];
    location?: string;
    availability?: 'online' | 'in-person' | 'both';
    college?: string;
    lookingForTeam?: boolean;
  }) => {
    let filtered = profiles;

    if (filters.name) {
      const term = filters.name.toLowerCase();
      filtered = filtered.filter(p => 
        p.name?.toLowerCase().includes(term)
      );
    }

    if (filters.skills && filters.skills.length > 0) {
      filtered = filtered.filter(p => 
        p.skills?.some(skill => filters.skills!.includes(skill))
      );
    }

    if (filters.location) {
      filtered = filtered.filter(p => p.location === filters.location);
    }

    if (filters.availability) {
      filtered = filtered.filter(p => 
        p.availableFor === filters.availability || p.availableFor === 'both'
      );
    }

    if (filters.college) {
      filtered = filtered.filter(p => p.college === filters.college);
    }

    if (filters.lookingForTeam !== undefined) {
      filtered = filtered.filter(p => p.lookingForTeam === filters.lookingForTeam);
    }

    return filtered;
  }, [profiles]);

  const getSuggestions = useCallback((userSkills: string[], limit = 5) => {
    return profiles
      .filter(p => p.skills?.some(skill => userSkills.includes(skill)))
      .slice(0, limit);
  }, [profiles]);

  return {
    profiles,
    loading,
    getProfileById,
    refreshProfiles,
    searchByName,
    filterBySkills,
    filterByLocation,
    filterByAvailability,
    filterByCollege,
    advancedSearch,
    getSuggestions,
  };
}
