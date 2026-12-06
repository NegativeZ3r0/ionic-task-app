// settings.page.ts
import { Component, inject } from '@angular/core';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonTitle,
  IonToggle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { logOutOutline, personCircleOutline } from 'ionicons/icons';

import { AuthService } from '../../services/auth';
import { TasksService } from '../../services/tasks';
import { ThemeService } from '../../services/theme';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonButton,
    IonIcon,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonToggle,
  ],
})
export class SettingsPage {
  themeService = inject(ThemeService);
  authService = inject(AuthService);
  private tasksService = inject(TasksService);
  private alertCtrl = inject(AlertController);

  constructor() {
    addIcons({ logOutOutline, personCircleOutline });
  }

  toggleChange(event: CustomEvent): void {
    this.themeService.setDarkTheme(event.detail.checked);
  }

  async onLogout(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Sign Out',
      message: 'Are you sure you want to sign out?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Sign Out',
          role: 'destructive',
          handler: () => {
            this.tasksService.clearTasks();
            this.authService.logout();
          },
        },
      ],
    });

    await alert.present();
  }
}
