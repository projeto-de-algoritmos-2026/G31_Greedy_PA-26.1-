import { Component, OnInit } from '@angular/core';
import * as L from 'leaflet';
import 'leaflet-routing-machine';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {
  private map!: L.Map;
  private startPoint: L.LatLng | null = null;
  private endPoint: L.LatLng | null = null;
  private startMarker: L.Marker | null = null;
  private endMarker: L.Marker | null = null;
  private routingControl: any = null;
  private routeCoordinates: L.LatLng[] = [];
  private breakpointMarkers: L.Marker[] = [];
  
  breakpoints: number[] = [];
  selectionStatus: { text: string; color: string } | null = { 
    text: 'Clique no mapa para selecionar o ponto de início', 
    color: '#2196f3' 
  };
  
  distanceInfo: string | null = null;

  constructor() {}

  ngOnInit(): void {
    this.initMap();
  }

  initMap() {
    this.map = L.map('map').setView([-16.0189, -48.0517], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap'
    }).addTo(this.map);

    // Capturar cliques no mapa
    this.map.on('click', (e: L.LeafletMouseEvent) => this.onMapClick(e));
  }

  private onMapClick(e: L.LeafletMouseEvent): void {
    if (!this.startPoint) {
      // Primeiro clique - definir ponto de início
      this.startPoint = e.latlng;
      this.startMarker = L.marker(e.latlng, {
        icon: L.icon({
          iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
          shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
          iconSize: [25, 41],
          iconAnchor: [12, 41],
          popupAnchor: [1, -34],
          shadowSize: [41, 41]
        })
      }).addTo(this.map);
      this.startMarker.bindPopup('Início').openPopup();
      
      this.selectionStatus = { 
        text: 'Ponto de início definido. Clique no mapa para o ponto de destino.', 
        color: '#ff9800' 
      };
    } else if (!this.endPoint) {
      // Segundo clique - definir ponto de fim e calcular rota
      this.endPoint = e.latlng;
      this.endMarker = L.marker(e.latlng, {
        icon: L.icon({
          iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
          shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
          iconSize: [25, 41],
          iconAnchor: [12, 41],
          popupAnchor: [1, -34],
          shadowSize: [41, 41]
        })
      }).addTo(this.map);
      this.endMarker.bindPopup('Destino').openPopup();
      
      this.selectionStatus = { 
        text: 'Calculando rota...', 
        color: '#9c27b0' 
      };
      
      this.calculateRoute();
    } else if (this.startPoint && this.endPoint && this.routeCoordinates.length > 0) {
      // Terceiro clique em diante - adicionar breakpoint se estiver próximo da rota
      const clickPoint = e.latlng;
      const closestPoint = this.findClosestPointOnRoute(clickPoint);
      
      if (closestPoint) {
        const { point, distance, accumulatedDistance } = closestPoint;
        
        // Verificar se o clique está próximo o suficiente da rota (dentro de 50 metros)
        if (distance < 50) {
          this.addBreakpoint(point, accumulatedDistance);
        }
      }
    }
  }

  private calculateRoute(): void {
    if (!this.startPoint || !this.endPoint) return;

    // Remover rota anterior se existir
    if (this.routingControl) {
      this.map.removeControl(this.routingControl);
    }

    this.routingControl = (L as any).Routing.control({
      waypoints: [
        L.latLng(this.startPoint.lat, this.startPoint.lng),
        L.latLng(this.endPoint.lat, this.endPoint.lng)
      ],
      routeWhileDragging: false,
      addWaypoints: false,
      draggableWaypoints: false,
      fitSelectedRoutes: true,
      showAlternatives: false,
      show: false
    }).addTo(this.map);

    // Capturar o evento routesfound
    this.routingControl.on('routesfound', (e: any) => {
      const routes = e.routes;
      const route = routes[0];
      
      if (route && route.coordinates) {
        this.calculateAccumulatedDistance(route.coordinates);
        this.selectionStatus = { 
          text: 'Rota calculada com sucesso!', 
          color: '#4caf50' 
        };
      }
    });

    this.routingControl.on('routingerror', (e: any) => {
      this.selectionStatus = { 
        text: 'Erro ao calcular rota. Tente outros pontos.', 
        color: '#f44336' 
      };
    });
  }

  private calculateAccumulatedDistance(coordinates: L.LatLng[]): void {
    if (coordinates.length < 2) {
      this.distanceInfo = 'Não há pontos suficientes para calcular distância.';
      return;
    }

    // Armazenar coordenadas da rota para uso posterior
    this.routeCoordinates = coordinates;

    let totalDistance = 0;
    const distances: number[] = [];

    for (let i = 0; i < coordinates.length - 1; i++) {
      const p1 = coordinates[i];
      const p2 = coordinates[i + 1];
      const segmentDistance = p1.distanceTo(p2);
      totalDistance += segmentDistance;
      distances.push(totalDistance);
    }

    const totalKm = (totalDistance / 1000).toFixed(2);
    this.distanceInfo = `Distância total: ${totalKm} km | Pontos na rota: ${coordinates.length}`;
    
    console.log('Distâncias acumuladas (em metros):', distances);
    console.log('Distância total:', totalDistance, 'metros');
  }

  private findClosestPointOnRoute(clickPoint: L.LatLng): { point: L.LatLng; distance: number; accumulatedDistance: number } | null {
    if (this.routeCoordinates.length === 0) return null;

    let closestPoint: L.LatLng | null = null;
    let minDistance = Infinity;
    let accumulatedDistance = 0;
    let closestAccumulatedDistance = 0;

    for (let i = 0; i < this.routeCoordinates.length - 1; i++) {
      const p1 = this.routeCoordinates[i];
      const p2 = this.routeCoordinates[i + 1];
      
      // Encontrar o ponto mais próximo no segmento
      const closest = this.closestPointOnSegment(clickPoint, p1, p2);
      const dist = clickPoint.distanceTo(closest);
      
      if (dist < minDistance) {
        minDistance = dist;
        closestPoint = closest;
        // Calcular distância acumulada até esse ponto
        const distToClosest = p1.distanceTo(closest);
        closestAccumulatedDistance = accumulatedDistance + distToClosest;
      }
      
      accumulatedDistance += p1.distanceTo(p2);
    }

    return closestPoint ? { point: closestPoint, distance: minDistance, accumulatedDistance: closestAccumulatedDistance } : null;
  }

  private closestPointOnSegment(point: L.LatLng, p1: L.LatLng, p2: L.LatLng): L.LatLng {
    const x = point.lat;
    const y = point.lng;
    const x1 = p1.lat;
    const y1 = p1.lng;
    const x2 = p2.lat;
    const y2 = p2.lng;

    const A = x - x1;
    const B = y - y1;
    const C = x2 - x1;
    const D = y2 - y1;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;

    if (lenSq !== 0) {
      param = dot / lenSq;
    }

    let xx, yy;

    if (param < 0) {
      xx = x1;
      yy = y1;
    } else if (param > 1) {
      xx = x2;
      yy = y2;
    } else {
      xx = x1 + param * C;
      yy = y1 + param * D;
    }

    return L.latLng(xx, yy);
  }

  private addBreakpoint(point: L.LatLng, distance: number): void {
    // Adicionar marcador visual
    const marker = L.marker(point, {
      icon: L.icon({
        iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41]
      })
    }).addTo(this.map);

    const distanceKm = (distance / 1000).toFixed(2);
    marker.bindPopup(`Breakpoint: ${distanceKm} km`).openPopup();

    this.breakpointMarkers.push(marker);
    this.breakpoints.push(distance);

    console.log('Breakpoint adicionado:', distance, 'metros');
    console.log('Todos os breakpoints:', this.breakpoints);
  }

  clearSelection(): void {
    this.startPoint = null;
    this.endPoint = null;
    this.distanceInfo = null;
    this.routeCoordinates = [];
    this.breakpoints = [];
    
    if (this.startMarker) {
      this.map.removeLayer(this.startMarker);
      this.startMarker = null;
    }
    
    if (this.endMarker) {
      this.map.removeLayer(this.endMarker);
      this.endMarker = null;
    }
    
    // Remover todos os marcadores de breakpoint
    this.breakpointMarkers.forEach(marker => {
      this.map.removeLayer(marker);
    });
    this.breakpointMarkers = [];
    
    if (this.routingControl) {
      this.map.removeControl(this.routingControl);
      this.routingControl = null;
    }
    
    this.selectionStatus = { 
      text: 'Clique no mapa para selecionar o ponto de início', 
      color: '#2196f3' 
    };
  }
}
